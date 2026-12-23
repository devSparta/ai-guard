package policy

import (
	"context"

	"github.com/your-team/ai-guard/backend/internal/security"
)

// ToolEvaluator определяет интерфейс проверки разрешений на вызов инструментов AI-агента.
type ToolEvaluator interface {
	EvaluateTool(ctx context.Context, userID string, tool string, args map[string]any) (security.Decision, error)
}

// Engine реализует проверку политик безопасности при вызове инструментов.
type Engine struct{}

// NewEngine создает экземпляр движка политик.
func NewEngine() *Engine {
	return &Engine{}
}

// EvaluateTool проверяет, разрешен ли вызов указанного инструмента.
func (e *Engine) EvaluateTool(ctx context.Context, userID string, tool string, args map[string]any) (security.Decision, error) {
	if tool == "delete_database" || tool == "exec_shell" {
		return security.DecisionBlock, nil
	}
	return security.DecisionAllow, nil
}

// ToolRiskDetector оценивает риск вызова внешних инструментов (реализует security.Detector).
type ToolRiskDetector struct {
	policy ToolEvaluator
}

// NewToolRiskDetector создает детектор рисков инструментов.
func NewToolRiskDetector(p ToolEvaluator) *ToolRiskDetector {
	return &ToolRiskDetector{policy: p}
}

// Analyze проверяет безопасность запрашиваемого инструмента.
func (d *ToolRiskDetector) Analyze(ctx context.Context, in security.SecurityInput) (security.DetectionResult, error) {
	if d.policy == nil || in.Source == "" {
		return security.DetectionResult{Detector: "ToolRiskDetector", Score: 0, Action: security.DecisionAllow}, nil
	}

	decision, err := d.policy.EvaluateTool(ctx, in.UserID, in.Source, nil)
	if err != nil {
		return security.DetectionResult{}, err
	}

	score := 0
	if decision == security.DecisionBlock {
		score = 100
	} else if decision == security.DecisionConfirm {
		score = 60
	}

	return security.DetectionResult{
		Detector: "ToolRiskDetector",
		Score:    score,
		Action:   decision,
	}, nil
}
