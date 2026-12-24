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
	"github.com/your-team/ai-guard/backend/internal/llm"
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
	apiClient{t, server.URL, admin}.expectError("GET", path, nil, 404, "NOT_FOUND")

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

		resource := "/approvals/" + pending.ID
		call(resource+"/resume", user, body{}, 409, nil)
		var details body
		call(resource, user, nil, 200, &details)
		if details["status"] != "PENDING" || details["risk_score"] == nil || details["can_resume"] != false {
			t.Fatal("incorrect pending state")
		}
		if tc.text == "[demo:email]" {
			preview := details["preview"].(map[string]any)
			if preview["to"] != "demo@example.com" || preview["subject"] != "AI Guard" || len(preview) != 2 {
				t.Fatal("unsafe or missing preview")
			}
			call(resource, admin, nil, 404, nil)
		}
		route := resource + "/decision"
		approve := body{"decision": "APPROVED"}
		call(route, tc.wrong, approve, 404, nil)
		call(route, tc.approver, approve, 200, nil)
		call(route, tc.approver, approve, 409, nil)
		call(resource, user, nil, 200, &details)
		if details["can_resume"] != true {
			t.Fatal("missing approved input")
		}
		if tc.kind == domain.SecurityDecisionReview {
			call(resource+"/resume", admin, body{}, 403, nil)
		}
		var result domain.Reply
		if tc.text == "[demo:email]" || tc.text == "[demo:review]" {
			call(resource+"/resume", user, body{}, 200, &result)
			call(resource+"/resume", user, body{}, 409, nil)
		} else {
			result = send(input, domain.SecurityDecisionAllow)
		}

		if result.Message == nil || result.Pending != nil || result.Security.Decision != domain.SecurityDecisionAllow {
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
	apiClient{t, server.URL, admin}.expectError("POST", "/approvals/"+review.ID+"/decision",
		body{"decision": "APPROVED"}, 409, "APPROVAL_EXPIRED")
	call(path, user, expired, 409, nil)
	call("/approvals/"+review.ID+"/resume", user, body{}, 409, nil)
	var state body
	call("/approvals/"+review.ID, user, nil, 200, &state)
	if state["status"] != "EXPIRED" || state["can_resume"] != false {
		t.Fatal("expired state")
	}

	var leaked int
	if err := conn.QueryRow(ctx, `
        SELECT count(*) FROM approvals ap JOIN requests r
          ON (r.org,r.actor,r.id)=(ap.org,ap.actor,ap.request_id)
        WHERE r.session_id=$1 AND ap.status IN ('USED','REJECTED')
          AND (ap.input_data IS NOT NULL OR ap.resume_data IS NOT NULL)
    `, session.ID).Scan(&leaked); err != nil || leaked != 0 {
		t.Fatal("approval payload retained", leaked, err)
	}

	var totals map[string]int
	call("/security/stats?scope=requests", admin, nil, 200, &totals)
	if totals["total"] != 6 || totals["allowed"] != 4 || totals["blocked"] != 1 || totals["review"] != 1 {
		t.Fatal("unexpected message counters", totals)
	}
	call("/security/stats", user, nil, 403, nil)
	call("/security/events", user, nil, 403, nil)
	call("/security/stats?scope=invalid", admin, nil, 400, nil)
	for _, q := range []string{
		"risk_min=50&risk_max=20", "risk_min=-1", "risk_max=101", "sort=random", "category=NA",
		"severity=NONE", "from=not-a-date", "user_id=oops",
	} {
		call("/security/events?"+q, admin, nil, 400, nil)
	}

	var activity struct{ Items []struct{ Total int } }
	call("/security/stats/activity?scope=requests", admin, nil, 200, &activity)
	count := 0
	for _, b := range activity.Items {
		count += b.Total
	}
	if len(activity.Items) != 7 || count != 6 {
		t.Fatal("incorrect weekly activity", activity)
	}
	call("/security/stats/activity?from=2020-01-01T00:00:00Z&to=2020-01-01T02:00:00Z&bucket=hour", admin, nil, 200, &activity)
	if len(activity.Items) != 2 || activity.Items[0].Total != 0 {
		t.Fatal("empty buckets")
	}
	for _, chart := range []string{"decisions", "severity", "categories"} {
		var group struct{ Items []body }
		call("/security/stats/"+chart, admin, nil, 200, &group)
		if len(group.Items) == 0 {
			t.Fatal("missing distribution", chart)
		}
	}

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

	var page struct {
		Total int
		Items []struct {
			Request  string `json:"request_id"`
			User     string `json:"user_id"`
			Security domain.SecurityResult
		}
	}
	query := "/security/events?category=PII_LEAK&source_type=USER_INPUT&decision=REVIEW" +
		"&risk_min=0&risk_max=100&sort=risk-desc&limit=1"
	call(query, admin, nil, 200, &page)
	if page.Total < 2 || len(page.Items) != 1 {
		t.Fatal("category filter", page)
	}
	first := page.Items[0]
	match := query + "&request_id=" + first.Request + "&user_id=" + first.User +
		"&severity=" + string(first.Security.Severity) + "&search=" + first.Request
	call(match, admin, nil, 200, &page)
	if page.Total != 1 || len(page.Items) != 1 {
		t.Fatal("combined filters", page)
	}
	call(query+"&offset=1000", admin, nil, 200, &page)
	if page.Total < 2 || len(page.Items) != 0 {
		t.Fatal("pagination total", page)
	}

	captured := make(chan []llm.Message, 12)
	model := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var input llm.GenerateRequest
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			http.Error(w, "invalid request", 400)
			return
		}
		captured <- input.Messages
		_ = json.NewEncoder(w).Encode(llm.GenerateResponse{Content: "ok", FinishReason: "stop"})
	}))
	defer model.Close()
	t.Setenv("LLM_PROVIDER", "http")
	t.Setenv("LLM_SERVICE_URL", model.URL)
	t.Setenv("LLM_SERVICE_TOKEN", uuid.NewString())
	cfg.Store = true
	start()

	for i := 0; i < 6; i++ {
		text := string(rune('A' + i))
		send(domain.MessageInput{ClientID: uuid.NewString(), Content: text}, domain.SecurityDecisionAllow)
		messages := <-captured
		if len(messages) != 2+2*min(i, 4) || messages[0].Role != llm.RoleSystem || messages[len(messages)-1].Content != text {
			t.Fatalf("unexpected context length for turn %d: %d", i, len(messages))
		}
		if i > 0 && (messages[1].Content != string(rune('A'+max(0, i-4))) ||
			messages[2].Role != llm.RoleAssistant || messages[2].Content != "ok") {
			t.Fatal("incorrect history order")
		}
	}

	var other struct{ ID string }
	call("/chat/sessions", user, body{}, 201, &other)
	next := domain.MessageInput{ClientID: uuid.NewString(), Content: "Next"}
	call("/chat/sessions/"+other.ID+"/messages", user, next, 200, nil)
	if len(<-captured) != 2 {
		t.Fatal("history crossed sessions")
	}

	call("/policies", admin, body{
		"decision": "REVIEW", "category": "PII_LEAK", "enabled": true,
	}, 201, nil)
	send(domain.MessageInput{ClientID: uuid.NewString(), Content: "Current policy"}, domain.SecurityDecisionAllow)
	if len(<-captured) != 2 {
		t.Fatal("history crossed policy change")
	}

	cfg.Store = false
	start()
	send(domain.MessageInput{ClientID: uuid.NewString(), Content: "New conversation"}, domain.SecurityDecisionAllow)
	if len(<-captured) != 2 {
		t.Fatal("history sent with storage disabled")
	}
}
