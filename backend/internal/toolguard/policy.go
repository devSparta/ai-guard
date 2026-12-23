package toolguard

import (
	"context"
	"errors"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/security"
	"github.com/your-team/ai-guard/backend/internal/security/policy"
)

// PolicyEvaluator — внешняя проверка вызова инструмента (Policy Engine).
type PolicyEvaluator interface {
	EvaluateTool(ctx context.Context, actor domain.Actor, tool string, args map[string]any) (domain.SecurityDecision, error)
}

// NoExternalPolicy — Policy Engine не используется, действуют только правила инструментов.
// Указывается явно, чтобы отсутствие политики не было случайным.
type NoExternalPolicy struct{}

func (NoExternalPolicy) EvaluateTool(context.Context, domain.Actor, string, map[string]any) (domain.SecurityDecision, error) {
	return domain.SecurityDecisionAllow, nil
}

// SecurityPolicy подключает Policy Engine из internal/security/policy.
//
// Перевод решений: ALLOW и LOG → ALLOW, CONFIRM → REQUIRE_CONFIRMATION, REVIEW → REVIEW,
// BLOCK и любое неизвестное значение → BLOCK.
//
// Policy Engine получает UUID пользователя из авторизованной сессии. Вызов без пользователя –
// ошибка, а не проверка «от имени никого»: Tool Guard вернёт ErrPolicyUnavailable.
type SecurityPolicy struct{ Engine policy.ToolEvaluator }

func (p SecurityPolicy) EvaluateTool(ctx context.Context, actor domain.Actor, tool string, args map[string]any) (domain.SecurityDecision, error) {
	if actor.ID == "" {
		return "", errors.New("user id is empty")
	}
	d, err := p.Engine.EvaluateTool(ctx, actor.ID, tool, args)
	if err != nil {
		return "", err
	}
	return FromSecurityDecision(d), nil
}

// FromSecurityDecision переводит решение Security Engine в решение домена.
func FromSecurityDecision(d security.Decision) domain.SecurityDecision {
	switch d {
	case security.DecisionAllow, security.DecisionLog:
		return domain.SecurityDecisionAllow
	case security.DecisionConfirm:
		return domain.SecurityDecisionRequireConfirmation
	case security.DecisionReview:
		return domain.SecurityDecisionReview
	default:
		return domain.SecurityDecisionBlock
	}
}
