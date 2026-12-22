package policy

import (
	"context"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

// Engine оценивает активные политики безопасности и разрешения инструментов.
type Engine struct {
	restrictedTools map[string]domain.SecurityDecision
}

// NewEngine создает экземпляр PolicyEngine со списком ограниченных инструментов.
func NewEngine() *Engine {
	return &Engine{
		restrictedTools: map[string]domain.SecurityDecision{
			"delete_database": domain.SecurityDecisionBlock,
			"exec_shell":      domain.SecurityDecisionBlock,
			"send_email":      domain.SecurityDecisionRequireConfirmation,
		},
	}
}

// ApplyPolicies проверяет, переопределяет ли какая-либо включенная политика базовое решение.
func (e *Engine) ApplyPolicies(results []domain.DetectionResult, policies []domain.Policy, defaultDecision domain.SecurityDecision) domain.SecurityDecision {
	decision := defaultDecision
	for _, r := range results {
		if !r.Matched {
			continue
		}
		for _, p := range policies {
			if p.Enabled && p.Category == r.Category {
				if decisionPriority(p.Decision) > decisionPriority(decision) {
					decision = p.Decision
				}
			}
		}
	}
	return decision
}

// EvaluateTool проверяет права доступа при вызове инструмента AI-агентом.
func (e *Engine) EvaluateTool(ctx context.Context, toolName string) domain.SecurityDecision {
	if dec, exists := e.restrictedTools[toolName]; exists {
		return dec
	}
	return domain.SecurityDecisionAllow
}

func decisionPriority(d domain.SecurityDecision) int {
	switch d {
	case domain.SecurityDecisionBlock:
		return 5
	case domain.SecurityDecisionReview:
		return 4
	case domain.SecurityDecisionRequireConfirmation:
		return 3
	case domain.SecurityDecisionAllowWithMasking:
		return 2
	default:
		return 1
	}
}
