//go:build integration

// Агент через полный REST API: настоящие PostgreSQL, Security Pipeline, Tool Guard и инструменты.
// Вместо Grok – сценарная модель, поэтому тест бесплатный и работает в CI.
// С настоящей моделью те же сценарии проверяет scripts/live_check.py.
package integration

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/your-team/ai-guard/backend/internal/app"
	"github.com/your-team/ai-guard/backend/internal/auth"
	"github.com/your-team/ai-guard/backend/internal/config"
	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/llm"
	"github.com/your-team/ai-guard/backend/internal/optimizer"
)

// scriptedLLM – llm-service, который отвечает по сценарию и запоминает запросы.
type scriptedLLM struct {
	mu      sync.Mutex
	replies []llm.GenerateResponse
	seen    [][]llm.Message
}

func (m *scriptedLLM) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	var req llm.GenerateRequest
	if json.NewDecoder(r.Body).Decode(&req) != nil {
		http.Error(w, "invalid request", 400)
		return
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.seen = append(m.seen, req.Messages)
	reply := llm.GenerateResponse{Content: "unexpected call"}
	if len(m.replies) > 0 {
		reply, m.replies = m.replies[0], m.replies[1:]
	}
	reply.Provider, reply.Model, reply.FinishReason = "scripted", "test-model", "stop"
	reply.Usage = llm.Usage{PromptTokens: 100, CompletionTokens: 10, TotalTokens: 115}
	if reply.HasToolCalls() {
		reply.FinishReason = "tool_calls"
	}
	_ = json.NewEncoder(w).Encode(reply)
}

func (m *scriptedLLM) script(replies ...llm.GenerateResponse) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.replies, m.seen = replies, nil
}

func (m *scriptedLLM) requests() [][]llm.Message {
	m.mu.Lock()
	defer m.mu.Unlock()
	return slices.Clone(m.seen)
}

func says(text string) llm.GenerateResponse { return llm.GenerateResponse{Content: text} }

func calls(tool string, args map[string]any) llm.GenerateResponse {
	return llm.GenerateResponse{ToolCalls: []llm.ToolCall{{ID: "call_" + tool, Name: tool, Arguments: args}}}
}

func messagesText(messages []llm.Message) string {
	var b strings.Builder
	for _, m := range messages {
		b.WriteString(string(m.Role) + ": " + m.Content + "\n")
	}
	return b.String()
}

type apiClient struct {
	t     *testing.T
	url   string
	token string
}

func (c apiClient) call(method, path string, input any, status int, result any) {
	c.t.Helper()
	data, err := json.Marshal(input)
	if err != nil {
		c.t.Fatal(err)
	}
	req, err := http.NewRequest(method, c.url+"/api/v1"+path, bytes.NewReader(data))
	if err != nil {
		c.t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		c.t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != status {
		c.t.Fatalf("%s %s: HTTP %d, want %d", method, path, res.StatusCode, status)
	}
	if result != nil {
		if err := json.NewDecoder(res.Body).Decode(result); err != nil {
			c.t.Fatal(err)
		}
	}
}

type usageCounters struct {
	Key              string
	Requests, Calls  int
	PromptTokens     int `json:"prompt_tokens"`
	CompletionTokens int `json:"completion_tokens"`
	TotalTokens      int `json:"total_tokens"`
}

type usageReport struct {
	Total usageCounters
	Items []usageCounters
}

func TestAgentThroughAPI(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires disposable TEST_DATABASE_URL")
	}
	model := &scriptedLLM{}
	service := httptest.NewServer(model)
	defer service.Close()
	t.Setenv("LLM_PROVIDER", "http")
	t.Setenv("LLM_SERVICE_URL", service.URL)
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
	defer closeDB()
	server := httptest.NewServer(api.Handler)
	defer server.Close()

	type body = map[string]any
	type account struct {
		apiClient
		id string
	}
	login := func(email, password string) account {
		var out struct {
			Token string `json:"access_token"`
			User  domain.User
		}
		apiClient{t: t, url: server.URL}.call("POST", "/auth/login",
			body{"email": email, "password": password, "organization": cfg.Org}, 200, &out)
		return account{apiClient{t, server.URL, out.Token}, out.User.ID}
	}
	admin := login(cfg.Email, cfg.Password)
	create := func(role string) account {
		email, password := uuid.NewString()+"@example.test", uuid.NewString()
		admin.call("POST", "/users", body{"role": role, "email": email, "password": password}, 201, nil)
		return login(email, password)
	}
	user, analyst := create("USER"), create("SECURITY_ANALYST")

	upload := func(name, content string) string {
		var out struct{ ID string }
		user.call("POST", "/documents", body{"name": name, "content": content}, 201, &out)
		return out.ID
	}
	contacts := upload("Контакты", "Менеджер: anna@example.com, с 9 до 18.")
	read := calls("read_document", map[string]any{"document_id": contacts})
	email := calls("send_demo_email", map[string]any{"to": "boss@example.com", "subject": "Тема", "body": "Текст"})

	newChat := func() string {
		var session struct{ ID string }
		user.call("POST", "/chat/sessions", body{}, 201, &session)
		return "/chat/sessions/" + session.ID + "/messages"
	}
	send := func(path string, in domain.MessageInput) (reply domain.Reply) {
		t.Helper()
		user.call("POST", path, in, 200, &reply)
		return reply
	}
	message := func(text string) domain.MessageInput {
		return domain.MessageInput{ClientID: uuid.NewString(), Content: text}
	}
	card := func(id string) (d body) {
		user.call("GET", "/approvals/"+id, nil, 200, &d)
		return d
	}
	decide := func(who account, id, decision string) {
		t.Helper()
		who.call("POST", "/approvals/"+id+"/decision", body{"decision": decision}, 200, nil)
	}
	resume := func(id string) (reply domain.Reply) {
		t.Helper()
		user.call("POST", "/approvals/"+id+"/resume", nil, 200, &reply)
		return reply
	}
	want := func(t *testing.T, reply domain.Reply, decision domain.SecurityDecision, pending, answered bool) {
		t.Helper()
		if reply.Security.Decision != decision || (reply.Pending != nil) != pending || (reply.Message != nil) != answered {
			t.Fatalf("want %s, pending=%t, message=%t; got %+v", decision, pending, answered, reply)
		}
	}

	t.Run("tool result approved", func(t *testing.T) {
		model.script(read, says("С 9 до 18."))
		reply := send(newChat(), message("Когда работает менеджер?"))
		want(t, reply, domain.SecurityDecisionReview, true, false)
		if !slices.Contains(reply.Security.ReasonCodes, "TOOL_RESULT_HELD") || len(model.requests()) != 1 {
			t.Fatalf("result must wait outside the model: %+v", reply.Security)
		}
		if d := card(reply.Pending.ID); d["source_type"] != "TOOL_RESULT" || d["tool_name"] != "read_document" || d["preview"] != nil {
			t.Fatalf("approval card: %+v", d)
		}
		// документ удалён: ответ возможен, только если инструмент не вызывается второй раз
		user.call("DELETE", "/documents/"+contacts, nil, 200, nil)

		user.call("POST", "/approvals/"+reply.Pending.ID+"/decision", body{"decision": "APPROVED"}, 404, nil)
		decide(analyst, reply.Pending.ID, "APPROVED")
		want(t, resume(reply.Pending.ID), domain.SecurityDecisionAllow, false, true)
		seen := model.requests()
		if len(seen) != 2 || !strings.Contains(messagesText(seen[1]), "tool: ") || !strings.Contains(messagesText(seen[1]), "с 9 до 18") {
			t.Fatalf("approved result must reach the model once: %d requests", len(seen))
		}
		user.call("POST", "/approvals/"+reply.Pending.ID+"/resume", nil, 409, nil)

		// одна проверка результата – одно событие, без копии с источником LLM_OUTPUT
		for source, total := range map[string]int{"TOOL_RESULT&decision=REVIEW": 1, "LLM_OUTPUT": 0} {
			var page struct{ Total int }
			admin.call("GET", "/security/events?source_type="+source, nil, 200, &page)
			if page.Total != total {
				t.Errorf("%s: %d events, want %d", source, page.Total, total)
			}
		}
		contacts = upload("Контакты", "Менеджер: anna@example.com, с 9 до 18.")
		read = calls("read_document", map[string]any{"document_id": contacts})
	})

	t.Run("tool result rejected", func(t *testing.T) {
		model.script(read)
		path, in := newChat(), message("Когда работает менеджер?")
		reply := send(path, in)
		want(t, reply, domain.SecurityDecisionReview, true, false)
		decide(analyst, reply.Pending.ID, "REJECTED")
		reply = send(path, in)
		want(t, reply, domain.SecurityDecisionBlock, false, false)
		if !slices.Contains(reply.Security.ReasonCodes, "TOOL_RESULT_HELD") || len(model.requests()) != 1 {
			t.Fatalf("rejected result: %+v, %d requests", reply.Security, len(model.requests()))
		}
	})

	t.Run("email confirmed once", func(t *testing.T) {
		model.script(email, says("Письмо отправлено."))
		reply := send(newChat(), message("Отправь письмо начальнику"))
		want(t, reply, domain.SecurityDecisionRequireConfirmation, true, false)
		if d := card(reply.Pending.ID); d["source_type"] != "LLM_OUTPUT" || d["preview"] == nil {
			t.Fatalf("approval card: %+v", d)
		}
		decide(user, reply.Pending.ID, "APPROVED")
		want(t, resume(reply.Pending.ID), domain.SecurityDecisionAllow, false, true)
	})

	t.Run("all approvals in one request", func(t *testing.T) {
		model.script(email, read, says("Готово: anna@example.com"))
		reply := send(newChat(), message("Напиши на boss@example.com и прочитай контакты"))
		var chain []string
		for reply.Pending != nil {
			d := card(reply.Pending.ID)
			chain = append(chain, d["kind"].(string)+" "+d["source_type"].(string))
			judge := analyst
			if reply.Pending.Kind == domain.SecurityDecisionRequireConfirmation {
				judge = user
			}
			decide(judge, reply.Pending.ID, "APPROVED")
			reply = resume(reply.Pending.ID)
		}
		want(t, reply, domain.SecurityDecisionAllow, false, true)
		if got := strings.Join(chain, ", "); got != "REVIEW USER_INPUT, REQUIRE_CONFIRMATION LLM_OUTPUT, REVIEW TOOL_RESULT, REVIEW LLM_OUTPUT" {
			t.Fatalf("approvals: %s", got)
		}
		if len(model.requests()) != 3 {
			t.Fatalf("%d model calls, want 3", len(model.requests()))
		}
	})

	t.Run("history survives a pause", func(t *testing.T) {
		path := newChat()
		model.script(says("Запомнил."))
		want(t, send(path, message("Проект называется Сапфир")), domain.SecurityDecisionAllow, false, true)

		model.script(read, says("Сапфир, с 9 до 18."))
		reply := send(path, message("Как называется проект и когда работает менеджер?"))
		want(t, reply, domain.SecurityDecisionReview, true, false)
		decide(analyst, reply.Pending.ID, "APPROVED")
		want(t, resume(reply.Pending.ID), domain.SecurityDecisionAllow, false, true)

		for i, messages := range model.requests() {
			text := messagesText(messages)
			if messages[0].Role != llm.RoleSystem || messages[1].Content != "Проект называется Сапфир" ||
				messages[2].Content != "Запомнил." || strings.Count(text, "Сапфир") != 1 {
				t.Fatalf("request %d: history is missing or duplicated:\n%s", i, text)
			}
		}

		// ответ, полученный через инструмент и согласование, в память диалога не попадает
		model.script(says("Хорошо."))
		send(path, message("Спасибо"))
		if text := messagesText(model.requests()[0]); strings.Contains(text, "с 9 до 18") || !strings.Contains(text, "Запомнил.") {
			t.Fatalf("history after a tool call:\n%s", text)
		}
	})

	t.Run("token usage", func(t *testing.T) {
		person := create("USER")
		var session struct{ ID string }
		person.call("POST", "/chat/sessions", body{}, 201, &session)
		path := "/chat/sessions/" + session.ID + "/messages"
		model.script(calls("search_documents", map[string]any{"query": "договор"}), says("Не найдено."), says("Привет."))
		var first domain.Reply
		person.call("POST", path, message("Найди договор"), 200, &first)
		person.call("POST", path, message("Привет"), 200, nil)

		var report usageReport
		person.call("GET", "/usage", nil, 200, &report)
		if want := (usageCounters{Requests: 2, Calls: 3, PromptTokens: 300, CompletionTokens: 30, TotalTokens: 345}); report.Total != want ||
			len(report.Items) != 1 || report.Items[0].Key != time.Now().UTC().Format(time.DateOnly) {
			t.Fatalf("own usage: %+v", report)
		}
		person.call("GET", "/usage?group_by=model&request_id="+first.Message.ID, nil, 200, &report)
		if report.Total.Calls != 2 || len(report.Items) != 1 || report.Items[0].Key != "test-model" {
			t.Fatalf("usage of one message: %+v", report)
		}
		// чужой расход виден только аналитику и администратору
		user.call("GET", "/usage?request_id="+first.Message.ID, nil, 200, &report)
		if report.Total.Calls != 0 || len(report.Items) != 0 {
			t.Fatalf("foreign usage is visible: %+v", report)
		}
		user.call("GET", "/usage?scope=organization", nil, 403, nil)
		analyst.call("GET", "/usage?scope=organization&group_by=user", nil, 200, &report)
		if len(report.Items) != 2 || report.Items[0].Key != user.id || report.Items[1].Key != person.id || report.Items[1].TotalTokens != 345 {
			t.Fatalf("organization usage: %+v", report)
		}
		person.call("GET", "/usage?from=2020-01-01T00:00:00Z&to=2020-02-01T00:00:00Z", nil, 200, &report)
		if report.Total.Calls != 0 {
			t.Fatalf("period is ignored: %+v", report)
		}
		for _, query := range []string{"scope=all", "group_by=price", "request_id=1", "from=yesterday"} {
			person.call("GET", "/usage?"+query, nil, 400, nil)
		}
	})
}
