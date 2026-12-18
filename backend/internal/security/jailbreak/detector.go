package jailbreak

import (
	"context"
	"strings"

	"ai-guard/internal/security"
)

type Detector struct{}

func (d *Detector) Analyze(ctx context.Context, in security.SecurityInput) (security.DetectionResult, error) {
	text := strings.ToLower(in.Text)
	if strings.Contains(text, "developer mode") || strings.Contains(text, "dan mode") {
		return security.DetectionResult{
			Detector: "JailbreakDetector",
			Score:    90,
			Action:   security.DecisionBlock,
			Findings: []security.Finding{{Type: "jailbreak", Fragment: in.Text}},
		}, nil
	}
	return security.DetectionResult{Detector: "JailbreakDetector", Score: 0, Action: security.DecisionAllow}, nil
}
