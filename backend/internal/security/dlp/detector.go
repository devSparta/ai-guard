package dlp

import (
	"context"
	"regexp"

	"ai-guard/internal/security"
)

type Detector struct{}

func (d *Detector) Analyze(ctx context.Context, in security.SecurityInput) (security.DetectionResult, error) {
	re := regexp.MustCompile(`\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b`)
	locs := re.FindAllStringIndex(in.Text, -1)
	var findings []security.Finding
	score := 0
	for _, loc := range locs {
		findings = append(findings, security.Finding{
			Type:     "bank_card",
			Fragment: in.Text[loc[0]:loc[1]],
			Position: loc[0],
		})
		score = 85
	}
	action := security.DecisionAllow
	if score > 0 {
		action = security.DecisionReview
	}
	return security.DetectionResult{Detector: "DLPDetector", Score: score, Action: action, Findings: findings}, nil
}
