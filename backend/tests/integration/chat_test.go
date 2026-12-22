//go:build integration

package integration

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/your-team/ai-guard/backend/internal/app"
	"github.com/your-team/ai-guard/backend/internal/auth"
	"github.com/your-team/ai-guard/backend/internal/config"
	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/optimizer"
)

func TestChatRuntime(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("requires disposable TEST_DATABASE_URL")
	}
	t.Setenv("LLM_PROVIDER", "mock")

	cfg := config.Config{
		DSN: url, Org: uuid.NewString(), Email: "admin@example.test", Password: uuid.NewString(),
		Tokens:        auth.Tokens{Key: []byte(uuid.NewString()), Access: time.Hour, Refresh: 24 * time.Hour},
		AgentStateKey: []byte(strings.ReplaceAll(uuid.NewString(), "-", "")),
		Fixture:       true, Problem: optimizer.Problem{W: 6, A: optimizer.Loads{100, 240, 80}},
	}

	var server *httptest.Server
	var closeDB func()
	start := func() {
		if server != nil {
			server.Close()
			closeDB()
		}
		api, closePool, err := app.Build(context.Background(), cfg)
		if err != nil {
			t.Fatal(err)
		}
		server = httptest.NewServer(api.Handler)
		closeDB = closePool
	}
	start()
	defer func() { server.Close(); closeDB() }()

	type body = map[string]any
	call := func(path, token string, input any, status int, result any) {
		t.Helper()
		data, err := json.Marshal(input)
		if err != nil {
			t.Fatal(err)
		}
		method := http.MethodPost
		if input == nil {
			method = http.MethodGet
		}
		req, err := http.NewRequest(method, server.URL+"/api/v1"+path, bytes.NewReader(data))
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Content-Type", "application/json")
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		res, err := server.Client().Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		if res.StatusCode != status {
			t.Fatalf("%s returned %d, want %d", path, res.StatusCode, status)
		}
		if result != nil {
			if err = json.NewDecoder(res.Body).Decode(result); err != nil {
				t.Fatal(err)
			}
		}
	}
	login := func(email, password string) string {
		var account map[string]any
		call("/auth/login", "", body{"email": email, "password": password, "organization": cfg.Org}, 200, &account)
		return account["access_token"].(string)
	}

	admin := login(cfg.Email, cfg.Password)
	pass := uuid.NewString()
	call("/users", admin, body{"role": "USER", "email": "person@example.test", "password": pass}, 201, nil)
	user := login("person@example.test", pass)

	var session struct{ ID string }
	call("/chat/sessions", user, body{}, 201, &session)
	path := "/chat/sessions/" + session.ID + "/messages"
	send := func(input domain.MessageInput, decision domain.SecurityDecision) domain.Reply {
		t.Helper()
		var reply domain.Reply
		call(path, user, input, 200, &reply)
		if reply.Security.Decision != decision {
			t.Fatalf("%s: got %s, expected %s", input.Content, reply.Security.Decision, decision)
		}
		return reply
	}

	for _, tc := range []struct {
		text                  string
		kind                  domain.SecurityDecision
		tool, approver, wrong string
	}{
		{"[demo:email]", domain.SecurityDecisionRequireConfirmation, "send_demo_email", user, admin},
		{"[demo:search]", domain.SecurityDecisionReview, "search_documents", admin, user},
		{"[demo:confirm]", domain.SecurityDecisionRequireConfirmation, "", user, admin},
		{"[demo:review]", domain.SecurityDecisionReview, "", admin, user},
	} {
		input := domain.MessageInput{ClientID: uuid.NewString(), Content: tc.text}
		pending := send(input, tc.kind).Pending
		if pending == nil || pending.ToolName != tc.tool || pending.Kind != tc.kind {
			t.Fatal("missing or incorrect approval", tc.text)
		}
		if tc.tool != "" && pending.ActionID == "" {
			t.Fatal("missing action ID")
		}
		if tc.text == "[demo:email]" {
			start()
		}
		if again := send(input, tc.kind).Pending; again == nil || again.ID != pending.ID {
			t.Fatal("duplicate approval")
		}

		route := "/approvals/" + pending.ID + "/decision"
		approve := body{"decision": "APPROVED"}
		call(route, tc.wrong, approve, 404, nil)
		call(route, tc.approver, approve, 200, nil)
		call(route, tc.approver, approve, 409, nil)
		if r := send(input, domain.SecurityDecisionAllow); r.Message == nil || r.Pending != nil {
			t.Fatal("missing final response")
		}
		if r := send(input, domain.SecurityDecisionAllow); r.Message != nil || r.Pending != nil {
			t.Fatal("replayed completed action")
		}
	}

	rejected := domain.MessageInput{ClientID: uuid.NewString(), Content: "[demo:email]"}
	pending := send(rejected, domain.SecurityDecisionRequireConfirmation).Pending
	call("/approvals/"+pending.ID+"/decision", user, body{"decision": "REJECTED"}, 200, nil)

	var history struct {
		Items []struct {
			ClientID string `json:"client_message_id"`
			Result   domain.Reply
		}
	}
	call(path, user, nil, 200, &history)
	if len(history.Items) == 0 || history.Items[0].ClientID != rejected.ClientID ||
		history.Items[0].Result.Pending != nil || history.Items[0].Result.Security.Decision != domain.SecurityDecisionBlock {
		t.Fatal("rejected action still pending in history")
	}
	send(rejected, domain.SecurityDecisionBlock)

	ctx := context.Background()
	conn, err := pgx.Connect(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close(ctx)

	expired := domain.MessageInput{ClientID: uuid.NewString(), Content: "[demo:search]"}
	review := send(expired, domain.SecurityDecisionReview).Pending
	if _, err = conn.Exec(ctx, `UPDATE approvals SET expires=now()-interval '1 minute' WHERE id=$1`, review.ID); err != nil {
		t.Fatal(err)
	}
	call("/approvals/"+review.ID+"/decision", admin, body{"decision": "APPROVED"}, 409, nil)
	call(path, user, expired, 409, nil)

	var legacy domain.Reply
	err = conn.QueryRow(ctx, `
        SELECT api_reply('{"security":{"decision":"ALLOW_WITH_MASKING","reason_codes":[]}}'::jsonb)
    `).Scan(&legacy)
	if err != nil || legacy.Security.Decision != domain.SecurityDecisionAllow ||
		len(legacy.Security.ReasonCodes) != 1 || legacy.Security.ReasonCodes[0] != "LEGACY_MASKED" {
		t.Fatal("legacy reply not normalized", err)
	}

	var stats map[string]int
	call("/security/stats", admin, nil, 200, &stats)
	if _, ok := stats["masked"]; ok || stats["confirmation"] == 0 || stats["review"] == 0 {
		t.Fatal("unexpected dashboard counters", stats)
	}
	call("/security/events?decision=ALLOW_WITH_MASKING", admin, nil, 400, nil)

	cfg.Fixture = false
	start()
	send(domain.MessageInput{ClientID: uuid.NewString(), Content: "call_tool:search_documents"}, domain.SecurityDecisionAllow)
	send(domain.MessageInput{ClientID: uuid.NewString(), Content: "leak_secret"}, domain.SecurityDecisionBlock)

	in := domain.MessageInput{ClientID: uuid.NewString(), Content: "person@example.com"}
	for i := 0; i < 2; i++ {
		p := send(in, domain.SecurityDecisionReview).Pending
		if p == nil {
			t.Fatal("review required for both request and response")
		}
		call("/approvals/"+p.ID+"/decision", admin, body{"decision": "APPROVED"}, 200, nil)
	}
	if r := send(in, domain.SecurityDecisionAllow); r.Message == nil || r.Message.Content != "[mock] "+in.Content {
		t.Fatal("approved output missing")
	}
}
