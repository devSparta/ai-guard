//go:build integration

package integration

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/your-team/ai-guard/backend/internal/app"
	"github.com/your-team/ai-guard/backend/internal/auth"
	"github.com/your-team/ai-guard/backend/internal/config"
	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/optimizer"
)

func contractAPI(t *testing.T, model http.Handler) apiClient {
	t.Helper()
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires disposable TEST_DATABASE_URL")
	}

	provider := httptest.NewServer(model)
	t.Cleanup(provider.Close)
	t.Setenv("LLM_PROVIDER", "http")
	t.Setenv("LLM_SERVICE_URL", provider.URL)
	t.Setenv("LLM_SERVICE_TOKEN", uuid.NewString())

	cfg := config.Config{
		DSN: dsn, Org: uuid.NewString(), Email: "admin@example.test", Password: uuid.NewString(),
		Tokens:        auth.Tokens{Key: []byte(uuid.NewString()), Access: time.Hour, Refresh: 24 * time.Hour},
		AgentStateKey: []byte(strings.ReplaceAll(uuid.NewString(), "-", "")),
		Store:         true, Problem: optimizer.Problem{W: 6, A: optimizer.Loads{100, 240, 80}},
	}

	api, closeDB, err := app.Build(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(closeDB)

	server := httptest.NewServer(api.Handler)
	t.Cleanup(server.Close)

	client := apiClient{t: t, url: server.URL}
	var login struct {
		Token string `json:"access_token"`
	}
	client.call("POST", "/auth/login", map[string]string{
		"email": cfg.Email, "password": cfg.Password, "organization": cfg.Org,
	}, 200, &login)
	client.token = login.Token
	return client
}

func TestPolicyEnabledRequired(t *testing.T) {
	for _, tc := range []struct {
		name   string
		update bool
		null   bool
	}{
		{"create omitted", false, false},
		{"create null", false, true},
		{"update omitted", true, false},
		{"update null", true, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			client := contractAPI(t, &scriptedLLM{})
			method, path := "POST", "/policies"
			body := map[string]any{"category": "SECRET_LEAK", "decision": "BLOCK"}
			var saved domain.Policy
			if tc.update {
				body["enabled"] = true
				client.call("POST", path, body, 201, &saved)
				delete(body, "enabled")
				body["version"] = saved.Version
				method, path = "PUT", path+"/"+saved.ID
			}
			if tc.null {
				body["enabled"] = nil
			}

			client.expectError(method, path, body, 400, "VALIDATION_ERROR")
			body["enabled"] = false
			status := 201
			if tc.update {
				status = 200
			}
			var result domain.Policy
			client.call(method, path, body, status, &result)
			if result.Enabled || result.Version != saved.Version+1 {
				t.Fatalf("explicit false: unexpected policy %+v", result)
			}
		})
	}
}

func (c apiClient) expectError(method, path string, body any, status int, code string) {
	c.t.Helper()
	var result struct{ Error struct{ Code string } }
	c.call(method, path, body, status, &result)
	if result.Error.Code != code {
		c.t.Fatalf("error code %q, want %q", result.Error.Code, code)
	}
}

func TestChatRequestContract(t *testing.T) {
	model := &scriptedLLM{}
	model.script(says("ok"))
	client := contractAPI(t, model)
	var session struct{ ID string }
	client.call("POST", "/chat/sessions", nil, 201, &session)
	path := "/chat/sessions/" + session.ID + "/messages"
	input := domain.MessageInput{ClientID: uuid.NewString()}

	for _, text := range []string{"", " \t ", strings.Repeat("я", 16001)} {
		input.Content = text
		client.expectError("POST", path, input, 400, "VALIDATION_ERROR")
	}
	if len(model.requests()) != 0 {
		t.Fatal("invalid input reached the model")
	}

	input.Content = strings.Repeat("я", 16000)
	var first, again domain.Reply
	client.call("POST", path, input, 200, &first)
	client.call("POST", path, input, 200, &again)
	if first.Security.Decision != domain.SecurityDecisionAllow || first.Message == nil ||
		first.Message.Content != "ok" || again.Message == nil || *again.Message != *first.Message {
		t.Fatal("expected the original answer on retry")
	}

	input.Content = "другой текст"
	client.expectError("POST", path, input, 409, "CONFLICT")
	if calls := len(model.requests()); calls != 1 {
		t.Fatalf("model calls = %d, want 1", calls)
	}
}

func TestUnavailableModel(t *testing.T) {
	client := contractAPI(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusServiceUnavailable)
	}))
	var session struct{ ID string }
	client.call("POST", "/chat/sessions", nil, 201, &session)
	input := domain.MessageInput{ClientID: uuid.NewString(), Content: "Hello"}
	client.expectError("POST", "/chat/sessions/"+session.ID+"/messages", input, 502, "LLM_UNAVAILABLE")
}

func TestChatQuotaResponse(t *testing.T) {
	client := contractAPI(t, &scriptedLLM{})
	var session struct{ ID string }
	client.call("POST", "/chat/sessions", nil, 201, &session)
	path := "/chat/sessions/" + session.ID + "/messages"
	input := domain.MessageInput{ClientID: uuid.NewString(), Content: "Hello"}
	for i := 0; i < 60; i++ {
		client.call("POST", path, input, 200, nil)
	}

	data, err := json.Marshal(input)
	if err != nil {
		t.Fatal(err)
	}
	req, err := http.NewRequest("POST", client.url+"/api/v1"+path, bytes.NewReader(data))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer "+client.token)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()

	var result struct{ Error struct{ Code string } }
	if err := json.NewDecoder(res.Body).Decode(&result); err != nil {
		t.Fatal(err)
	}
	wait, err := strconv.Atoi(res.Header.Get("Retry-After"))
	if res.StatusCode != 429 || result.Error.Code != "RATE_LIMITED" || err != nil || wait < 1 || wait > 60 {
		t.Fatalf("quota response: HTTP %d, code %q, retry %q", res.StatusCode, result.Error.Code, res.Header.Get("Retry-After"))
	}
}
