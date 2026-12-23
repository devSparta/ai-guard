package toolguard

import (
	"context"
	"testing"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/security"
)

// userPolicy запрещает инструменты одному пользователю.
type userPolicy struct{ denied string }

func (p userPolicy) EvaluateTool(_ context.Context, userID, _ string, _ map[string]any) (security.Decision, error) {
	if userID == p.denied {
		return security.DecisionBlock, nil
	}
	return security.DecisionAllow, nil
}

func TestPolicyEngineReceivesUser(t *testing.T) {
	const alice, bob = "7c9e6679-7425-40de-944b-e07fc1f90ae7", "e4d909c2-90d0-4b1f-8f3e-2a7c5b9d1e0f"
	p := SecurityPolicy{Engine: userPolicy{denied: alice}}
	for user, want := range map[string]domain.SecurityDecision{
		alice: domain.SecurityDecisionBlock,
		bob:   domain.SecurityDecisionAllow,
	} {
		got, err := p.EvaluateTool(context.Background(), domain.Actor{User: domain.User{ID: user}}, "read_document", nil)
		if err != nil || got != want {
			t.Errorf("%s: got %s %v, want %s", user, got, err, want)
		}
	}
	if _, err := p.EvaluateTool(context.Background(), domain.Actor{}, "read_document", nil); err == nil {
		t.Error("call without a user must fail")
	}
}

func TestLegacyMaskingDecisionIsRejected(t *testing.T) {
	const legacy = domain.SecurityDecision("ALLOW_WITH_MASKING")
	good := newGuard(t, NoExternalPolicy{}, DefaultConfig())
	cfg := DefaultConfig()
	cfg.Overrides = map[string]domain.SecurityDecision{"read_document": legacy}
	if _, err := New(good.registry, NoExternalPolicy{}, cfg); err == nil {
		t.Error("removed decision accepted in overrides")
	}
	g := newGuard(t, fixedPolicy{decision: legacy}, DefaultConfig())
	if v := check(t, g, Request{Call: call("search_documents", map[string]any{"query": "договор"})}); v.Decision != domain.SecurityDecisionBlock {
		t.Errorf("removed decision from policy engine: %s", v.Decision)
	}
}
