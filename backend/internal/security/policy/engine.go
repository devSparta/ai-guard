package policy

import (
	"context"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

// Tool names — реальные инструменты AI-агента, согласованные с командой.
const (
	ToolSearchDocuments = "search_documents"
	ToolReadDocument    = "read_document"
	ToolSendDemoEmail   = "send_demo_email"
)

// ToolRule задает базовую политику доступа к инструменту с учётом роли и уровня риска.
type ToolRule struct {
	Tool             string
	DefaultDecision  domain.SecurityDecision
	AllowAdminBypass bool
	BlockOnHighRisk  bool
	ReasonCode       string
}

// Engine оценивает активные политики безопасности и единые правила для Tool Guard.
type Engine struct {
	toolRules map[string]ToolRule
}

// NewEngine создает экземпляр PolicyEngine с правилами для реальных инструментов системы.
func NewEngine() *Engine {
	return &Engine{
		toolRules: map[string]ToolRule{
			ToolSearchDocuments: {
				Tool:             ToolSearchDocuments,
				DefaultDecision:  domain.SecurityDecisionAllow,
				AllowAdminBypass: true,
				BlockOnHighRisk:  true,
				ReasonCode:       "POLICY_TOOL_SEARCH_DOCS",
			},
			ToolReadDocument: {
				Tool:             ToolReadDocument,
				DefaultDecision:  domain.SecurityDecisionAllow,
				AllowAdminBypass: true,
				BlockOnHighRisk:  true,
				ReasonCode:       "POLICY_TOOL_READ_DOC",
			},
			ToolSendDemoEmail: {
				Tool:             ToolSendDemoEmail,
				DefaultDecision:  domain.SecurityDecisionRequireConfirmation,
				AllowAdminBypass: false,
				BlockOnHighRisk:  true,
				ReasonCode:       "POLICY_TOOL_SEND_DEMO_EMAIL_CONFIRM",
			},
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

// EvaluateTool возвращает единое решение для Tool Guard при вызове инструмента агентом.
// Исключает противоречия между Policy Engine и Tool Guard:
//   - неизвестные инструменты блокируются (fail-closed);
//   - при высоком риске (score >= 85) или утечке секретов/PII отправка писем блокируется;
//   - штатный вызов send_demo_email требует подтверждения пользователя (REQUIRE_CONFIRMATION).
func (e *Engine) EvaluateTool(
	ctx context.Context,
	actor domain.Actor,
	toolName string,
	currentRiskScore int,
	policies []domain.Policy,
) (domain.SecurityDecision, string) {
	rule, exists := e.toolRules[toolName]
	if !exists {
		return domain.SecurityDecisionBlock, "POLICY_UNKNOWN_TOOL_BLOCKED"
	}

	decision := rule.DefaultDecision
	reason := rule.ReasonCode

	if rule.BlockOnHighRisk && currentRiskScore >= 85 {
		return domain.SecurityDecisionBlock, "POLICY_HIGH_RISK_TOOL_BLOCKED"
	}

	// Проверяем, не заблокирована ли категория UNSAFE_TOOL_CALL в динамических политиках БД
	for _, p := range policies {
		if p.Enabled && p.Category == domain.ThreatUnsafeToolCall {
			if decisionPriority(p.Decision) > decisionPriority(decision) {
				decision = p.Decision
				reason = "POLICY_OVERRIDE_UNSAFE_TOOL"
			}
		}
	}

	// Если вызов read_document или search_documents при среднем риске (утечка PII) — отправляем на review
	if (toolName == ToolReadDocument || toolName == ToolSearchDocuments) && currentRiskScore >= 60 && !actor.Admin() {
		if decisionPriority(domain.SecurityDecisionReview) > decisionPriority(decision) {
			decision = domain.SecurityDecisionReview
			reason = "POLICY_DOC_ACCESS_REVIEW_REQUIRED"
		}
	}

	return decision, reason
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
