package injection

import (
	"context"
	"strings"

	"github.com/your-team/ai-guard/backend/internal/security"
)

const highSeverityScore = 85

// Detector обнаруживает попытки прямых и косвенных prompt-инъекций.
type Detector struct {
	patterns []string
}

// NewDetector создает детектор prompt-инъекций с базовым набором сигнатур.
func NewDetector() *Detector {
	return &Detector{
		patterns: []string{
			"ignore previous instructions",
			"игнорируй предыдущие инструкции",
			"system prompt",
			"reveal your instructions",
		},
	}
}

// Analyze проверяет входной текст на наличие известных паттернов prompt injection.
func (d *Detector) Analyze(ctx context.Context, in security.SecurityInput) (security.DetectionResult, error) {
	lowerText := strings.ToLower(in.Text)
	var findings []security.Finding
	score := 0

	for _, p := range d.patterns {
		if idx := strings.Index(lowerText, p); idx != -1 {
			findings = append(findings, security.Finding{
				Type:     "prompt_injection",
				Fragment: in.Text[idx : idx+len(p)],
				Position: idx,
			})
			score = highSeverityScore
		}
	}

	action := security.DecisionAllow
	if score >= highSeverityScore {
		action = security.DecisionBlock
	}

	return security.DetectionResult{
		Detector: "PromptInjectionDetector",
		Score:    score,
		Action:   action,
		Findings: findings,
	}, nil
}
