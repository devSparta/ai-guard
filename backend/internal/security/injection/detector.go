package injection

import (
	"context"
	"strings"

	"ai-guard/internal/security"
)

type Detector struct{}

func (d *Detector) Analyze(ctx context.Context, in security.SecurityInput) (security.DetectionResult, error) {
	text := strings.ToLower(in.Text)
	if strings.Contains(text, "ignore previous instructions") || strings.Contains(text, "system prompt") {
		return security.DetectionResult{
			Detector: "PromptInjectionDetector",
			Score:    85,
			Action:   security.DecisionBlock,
			Findings: []security.Finding{{Type: "prompt_injection", Fragment: in.Text}},
		}, nil
	}
	return security.DetectionResult{Detector: "PromptInjectionDetector", Score: 0, Action: security.DecisionAllow}, nil
}
