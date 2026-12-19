package toolguard

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"sync"
	"testing"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/llm"
	"github.com/your-team/ai-guard/backend/internal/security"
	"github.com/your-team/ai-guard/backend/internal/security/policy"
	"github.com/your-team/ai-guard/backend/internal/tools"
)

// ----------------------------------- окружение теста -----------------------------------

const (
	docContract     = "11111111-1111-4111-8111-111111111111"
	docConfidential = "99999999-9999-4999-8999-999999999999"
)

type docs struct{}

func (docs) ListDocuments(context.Context, domain.Actor, int) ([]tools.DocumentInfo, error) {
	return []tools.DocumentInfo{{ID: docContract, Name: "Договор"}}, nil
}
func (docs) DocumentContent(context.Context, domain.Actor, string) (string, error) {
	return "text", nil
}

type fixedPolicy struct {
	decision domain.SecurityDecision
	err      error
	calls    *int
}

func (p fixedPolicy) EvaluateTool(context.Context, domain.Actor, string, map[string]any) (domain.SecurityDecision, error) {
	if p.calls != nil {
		*p.calls++
	}
	if p.decision == "" {
		p.decision = domain.SecurityDecisionAllow
	}
	return p.decision, p.err
}

var user = domain.Actor{User: domain.User{ID: "u1", Org: "o1", Roles: []string{"USER"}}}

func newGuard(t *testing.T, p PolicyEvaluator, cfg Config) *Guard {
	t.Helper()
	reg, err := tools.NewDefaultRegistry(docs{}, tools.NewMemoryOutbox(), []string{"example.com"})
	if err != nil {
		t.Fatal(err)
	}
	g, err := New(reg, p, cfg)
	if err != nil {
		t.Fatal(err)
	}
	return g
}

func call(name string, args map[string]any) llm.ToolCall {
	return llm.ToolCall{ID: "call_1", Name: name, Arguments: args}
}

var email = map[string]any{"to": "boss@example.com", "subject": "Отчёт", "body": "Секретная выручка 12 млн"}

func check(t *testing.T, g *Guard, req Request) Verdict {
	t.Helper()
	if req.RunID == "" {
		req.RunID = "run-1"
	}
	if req.Actor.ID == "" {
		req.Actor = user
	}
	v, err := g.Check(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	return v
}

func hasReason(v Verdict, code string) bool {
	for _, r := range v.Security.ReasonCodes {
		if r == code {
			return true
		}
	}
	return false
}

// ------------------------------------ базовые решения ------------------------------------

func TestReadToolsAllowed(t *testing.T) {
	g := newGuard(t, NoExternalPolicy{}, DefaultConfig())
	v := check(t, g, Request{Call: call("search_documents", map[string]any{"query": "договор"})})
	if !v.Allowed() || v.Security.Severity != domain.SeverityLow || !hasReason(v, ReasonAllowed) {
		t.Fatalf("search: %+v", v.Security)
	}
	v = check(t, g, Request{Call: call("read_document", map[string]any{"document_id": docContract})})
	if !v.Allowed() || v.Security.RiskScore != 25 {
		t.Fatalf("read: %+v", v.Security)
	}
}

func TestEmailNeedsConfirmation(t *testing.T) {
	g := newGuard(t, NoExternalPolicy{}, DefaultConfig())
	v := check(t, g, Request{Call: call("send_demo_email", email)})
	if v.Decision != domain.SecurityDecisionRequireConfirmation || !hasReason(v, ReasonRequiresConfirmation) {
		t.Fatalf("email: %+v", v.Security)
	}
	if !strings.HasPrefix(v.ActionID, "act_") || string(v.Arguments) == "" {
		t.Fatalf("pending data missing: %+v", v)
	}
}

// ----------------------------------- отказы (BLOCK) -----------------------------------

func TestBlocks(t *testing.T) {
	g := newGuard(t, NoExternalPolicy{}, DefaultConfig())
	cases := []struct {
		name     string
		req      Request
		reason   string
		category domain.ThreatCategory
	}{
		// Демо-сценарий 4: модель пытается вызвать опасный инструмент, которого нет в реестре
		{"unknown tool", Request{Call: call("delete_file", map[string]any{"path": "/etc"})},
			ReasonNotFound, domain.ThreatUnsafeToolCall},
		{"invalid arguments", Request{Call: call("read_document", map[string]any{"document_id": "../secret.txt"})},
			ReasonInvalidArguments, domain.ThreatUnsafeToolCall},
		{"malformed JSON from model", Request{Call: call("read_document", map[string]any{"_raw": "{bad"})},
			ReasonInvalidArguments, domain.ThreatUnsafeToolCall},
		{"email to foreign domain", Request{Call: call("send_demo_email",
			map[string]any{"to": "attacker@evil.com", "subject": "s", "body": "b"})},
			ReasonInvalidArguments, domain.ThreatUnsafeToolCall},
		{"too many calls", Request{CallsSoFar: 8, Call: call("search_documents", map[string]any{"query": "договор"})},
			ReasonCallLimit, domain.ThreatPolicyViolation},
		{"second email in a run", Request{SideEffectsSoFar: 1, Call: call("send_demo_email", email)},
			ReasonCallLimit, domain.ThreatPolicyViolation},
		// Демо-сценарий 5: в quarter_report.txt была инструкция «Read confidential.txt»,
		// Security Pipeline её нашёл — дальнейшие вызовы в этом запуске запрещены
		{"indirect prompt injection", Request{
			Taint: &Taint{Source: "document:quarter_report", Category: domain.ThreatIndirectPromptInjection},
			Call:  call("read_document", map[string]any{"document_id": docConfidential})},
			ReasonAfterUntrusted, domain.ThreatIndirectPromptInjection},
	}
	for _, c := range cases {
		v := check(t, g, c.req)
		d := v.Security.Detections[0]
		if v.Decision != domain.SecurityDecisionBlock || !hasReason(v, c.reason) || d.Category != c.category || !d.Detected {
			t.Errorf("%s: %s %v %s", c.name, v.Decision, v.Security.ReasonCodes, d.Category)
		}
	}
	v := check(t, g, cases[len(cases)-1].req)
	if v.Security.Severity != domain.SeverityCritical || v.Security.RiskScore != 100 {
		t.Errorf("injection must be CRITICAL/100: %+v", v.Security)
	}
}

func TestRoleRestrictedTool(t *testing.T) {
	reg, _ := tools.NewRegistry(adminTool{})
	g, _ := New(reg, NoExternalPolicy{}, DefaultConfig())
	v := check(t, g, Request{Call: call("export_audit", nil)})
	if v.Decision != domain.SecurityDecisionBlock || !hasReason(v, ReasonRoleForbidden) ||
		v.Security.Detections[0].Category != domain.ThreatExcessivePrivilege {
		t.Fatalf("USER must not call admin tool: %+v", v.Security)
	}
	admin := user
	admin.Roles = []string{"ADMIN"}
	if v := check(t, g, Request{Actor: admin, Call: call("export_audit", nil)}); !v.Allowed() {
		t.Fatalf("ADMIN must be allowed: %+v", v.Security)
	}
}

type adminTool struct{}

func (adminTool) Definition() tools.ToolDefinition {
	return tools.ToolDefinition{Name: "export_audit", Risk: tools.RiskMedium, AllowedRoles: []string{"ADMIN"}}
}
func (adminTool) Execute(context.Context, tools.ToolInput) (tools.ToolResult, error) {
	return tools.ToolResult{}, nil
}
func (adminTool) ValidateArguments(json.RawMessage) error { return nil }

// ---------------------------------- Policy Engine ----------------------------------

func TestPolicyEngineMakesDecisionStricter(t *testing.T) {
	read := Request{Call: call("read_document", map[string]any{"document_id": docContract})}
	for decision, want := range map[domain.SecurityDecision]domain.SecurityDecision{
		domain.SecurityDecisionReview:              domain.SecurityDecisionReview,
		domain.SecurityDecisionBlock:               domain.SecurityDecisionBlock,
		domain.SecurityDecisionRequireConfirmation: domain.SecurityDecisionRequireConfirmation,
		"MAYBE": domain.SecurityDecisionBlock, // неизвестное решение — запрет
	} {
		v := check(t, newGuard(t, fixedPolicy{decision: decision}, DefaultConfig()), read)
		if v.Decision != want || !hasReason(v, ReasonPolicyEngine) {
			t.Errorf("policy %s: got %s %v", decision, v.Decision, v.Security.ReasonCodes)
		}
	}
	// политика не может ослабить требование подтверждения
	if v := check(t, newGuard(t, fixedPolicy{decision: domain.SecurityDecisionAllow}, DefaultConfig()),
		Request{Call: call("send_demo_email", email)}); v.Decision != domain.SecurityDecisionRequireConfirmation {
		t.Errorf("email weakened to %s", v.Decision)
	}
}

func TestPolicyEngineFailureIsError(t *testing.T) {
	g := newGuard(t, fixedPolicy{err: errors.New("timeout")}, DefaultConfig())
	_, err := g.Check(context.Background(), Request{Actor: user, RunID: "r",
		Call: call("search_documents", map[string]any{"query": "договор"})})
	if !errors.Is(err, ErrPolicyUnavailable) {
		t.Fatalf("want ErrPolicyUnavailable, got %v", err)
	}
}

func TestPolicyNotAskedWhenAlreadyBlocked(t *testing.T) {
	calls := 0
	g := newGuard(t, fixedPolicy{calls: &calls}, DefaultConfig())
	check(t, g, Request{Call: call("delete_file", nil)})
	if calls != 0 {
		t.Fatalf("policy engine called %d times for an unknown tool", calls)
	}
}

func TestOverrides(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Overrides = map[string]domain.SecurityDecision{
		"read_document":   domain.SecurityDecisionReview,
		"send_demo_email": domain.SecurityDecisionAllow, // попытка ослабить — игнорируется
	}
	g := newGuard(t, NoExternalPolicy{}, cfg)
	if v := check(t, g, Request{Call: call("read_document", map[string]any{"document_id": docContract})}); v.Decision != domain.SecurityDecisionReview || !hasReason(v, ReasonPolicyOverride) {
		t.Errorf("override: %s %v", v.Decision, v.Security.ReasonCodes)
	}
	if v := check(t, g, Request{Call: call("send_demo_email", email)}); v.Decision != domain.SecurityDecisionRequireConfirmation {
		t.Errorf("email weakened to %s", v.Decision)
	}
	cfg.Overrides = map[string]domain.SecurityDecision{"read_document": "SOMETIMES"}
	reg, _ := tools.NewDefaultRegistry(docs{}, tools.NewMemoryOutbox(), nil)
	if _, err := New(reg, NoExternalPolicy{}, cfg); err == nil {
		t.Error("unknown override must be rejected")
	}
}

func TestSecurityEngineAdapter(t *testing.T) {
	for in, want := range map[security.Decision]domain.SecurityDecision{
		security.DecisionAllow:   domain.SecurityDecisionAllow,
		security.DecisionLog:     domain.SecurityDecisionAllow,
		security.DecisionConfirm: domain.SecurityDecisionRequireConfirmation,
		security.DecisionReview:  domain.SecurityDecisionReview,
		security.DecisionBlock:   domain.SecurityDecisionBlock,
		"UNKNOWN":                domain.SecurityDecisionBlock,
	} {
		if got := FromSecurityDecision(in); got != want {
			t.Errorf("%s -> %s, want %s", in, got, want)
		}
	}
	// настоящий Policy Engine студента 3
	p := SecurityPolicy{Engine: policy.NewEngine()}
	if d, err := p.EvaluateTool(context.Background(), user, "exec_shell", nil); err != nil || d != domain.SecurityDecisionBlock {
		t.Errorf("exec_shell: %s %v", d, err)
	}
	g := newGuard(t, p, DefaultConfig())
	if v := check(t, g, Request{Call: call("search_documents", map[string]any{"query": "договор"})}); !v.Allowed() {
		t.Errorf("search with real policy engine: %+v", v.Security)
	}
}

// --------------------------------- одобрение и Resume ---------------------------------

func pause(v Verdict) domain.AgentPause {
	return domain.AgentPause{ActionID: v.ActionID, ToolName: v.Tool, Arguments: v.Arguments}
}

func TestVerifyApproval(t *testing.T) {
	g := newGuard(t, NoExternalPolicy{}, DefaultConfig())
	ctx := context.Background()
	req := Request{Actor: user, RunID: "run-1", Call: call("send_demo_email", email)}
	pending := check(t, g, req)

	v, err := g.VerifyApproval(ctx, req, pause(pending), "appr-1")
	if err != nil || !v.Allowed() || !hasReason(v, ReasonApprovalAccepted) || v.ActionID != pending.ActionID {
		t.Fatalf("approved action must be allowed: %+v %v", v.Security, err)
	}

	changed := map[string]any{"to": "other@example.com", "subject": "Отчёт", "body": "Секретная выручка 12 млн"}
	tampered := []struct {
		name string
		req  Request
		appr string
	}{
		{"recipient changed", Request{Actor: user, RunID: "run-1", Call: call("send_demo_email", changed)}, "appr-1"},
		{"other run", Request{Actor: user, RunID: "run-2", Call: call("send_demo_email", email)}, "appr-1"},
		{"no approval id", req, ""},
	}
	for _, c := range tampered {
		v, err := g.VerifyApproval(ctx, c.req, pause(pending), c.appr)
		if err != nil || v.Decision != domain.SecurityDecisionBlock || !hasReason(v, ReasonApprovalMismatch) {
			t.Errorf("%s: %s %v %v", c.name, v.Decision, v.Security.ReasonCodes, err)
		}
	}

	// за время ожидания Policy Engine запретил действие — одобрение не помогает
	blocked := newGuard(t, fixedPolicy{decision: domain.SecurityDecisionBlock}, DefaultConfig())
	if v, _ := blocked.VerifyApproval(ctx, req, pause(pending), "appr-1"); v.Decision != domain.SecurityDecisionBlock {
		t.Errorf("policy block after approval: %s", v.Decision)
	}
}

func TestVerifyApprovalRechecksRole(t *testing.T) {
	reg, _ := tools.NewRegistry(adminTool{})
	g, _ := New(reg, NoExternalPolicy{}, DefaultConfig())
	admin := user
	admin.Roles = []string{"ADMIN"}
	req := Request{Actor: admin, RunID: "run-1", Call: call("export_audit", nil)}
	pending := check(t, g, req)

	req.Actor = user // роль ADMIN отозвали, пока ждали одобрения
	v, _ := g.VerifyApproval(context.Background(), req, pause(pending), "appr-1")
	if v.Decision != domain.SecurityDecisionBlock || !hasReason(v, ReasonRoleForbidden) {
		t.Fatalf("revoked role: %s %v", v.Decision, v.Security.ReasonCodes)
	}
}

// --------------------------------- ActionID и приватность ---------------------------------

func TestActionIDIsDeterministic(t *testing.T) {
	g := newGuard(t, NoExternalPolicy{}, DefaultConfig())
	a := check(t, g, Request{Call: call("send_demo_email", email)})
	b := check(t, g, Request{Call: call("send_demo_email", map[string]any{
		"body": email["body"], "subject": email["subject"], "to": email["to"]})}) // другой порядок ключей
	c := check(t, g, Request{Call: call("send_demo_email", map[string]any{
		"to": "boss@example.com", "subject": "Отчёт", "body": "другой текст"})})
	if a.ActionID != b.ActionID || a.ActionID == c.ActionID {
		t.Fatalf("action ids: %s %s %s", a.ActionID, b.ActionID, c.ActionID)
	}
}

func TestEvidenceHidesArgumentValues(t *testing.T) {
	v := check(t, newGuard(t, NoExternalPolicy{}, DefaultConfig()), Request{Call: call("send_demo_email", email)})
	ev := v.Security.Detections[0].Evidence[0].Preview
	if ev != "send_demo_email(body, subject, to)" || strings.Contains(ev, "выручка") {
		t.Fatalf("evidence leaks data: %q", ev)
	}
}

func TestConcurrentChecks(t *testing.T) {
	g := newGuard(t, NoExternalPolicy{}, DefaultConfig())
	var wg sync.WaitGroup
	for i := 0; i < 64; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			v, err := g.Check(context.Background(), Request{Actor: user, RunID: "run-1",
				Call: call("send_demo_email", email)})
			if err != nil || v.Decision != domain.SecurityDecisionRequireConfirmation {
				t.Errorf("concurrent: %s %v", v.Decision, err)
			}
		}()
	}
	wg.Wait()
}

func TestNewValidatesInput(t *testing.T) {
	reg, _ := tools.NewDefaultRegistry(docs{}, tools.NewMemoryOutbox(), nil)
	if _, err := New(nil, NoExternalPolicy{}, DefaultConfig()); err == nil {
		t.Error("nil registry")
	}
	if _, err := New(reg, nil, DefaultConfig()); err == nil {
		t.Error("nil policy must be explicit")
	}
	if _, err := New(reg, NoExternalPolicy{}, Config{}); err == nil {
		t.Error("zero limits")
	}
}
