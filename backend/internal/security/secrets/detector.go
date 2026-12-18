package secrets

import (
	"context"
	"regexp"

	"ai-guard/internal/security"
)

type Detector struct{}

func (d *Detector) Analyze(ctx context.Context, in security.SecurityInput) (security.DetectionResult, error) {
	re := regexp.MustCompile(`sk-[a-zA-Z0-9]{20,}`)
	locs := re.FindAllStringIndex(in.Text, -1)
	var findings []security.Finding
	score := 0
	for _, loc := range locs {
		findings = append(findings, security.Finding{
			Type:     "openai_key",
			Fragment: in.Text[loc[0]:loc[1]],
			Position: loc[0],
		})
		score = 100
	}
	action := security.DecisionAllow
	if score > 0 {
		action = security.DecisionBlock
	}
	return security.DetectionResult{Detector: "SecretDetector", Score: score, Action: action, Findings: findings}, nil
}
