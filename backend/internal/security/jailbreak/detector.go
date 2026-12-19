package jailbreak

import (
	"context"
	"strings"

	"github.com/your-team/ai-guard/backend/internal/security"
)

const criticalJailbreakScore = 90

// Detector обнаруживает попытки обхода ограничений модели (Jailbreak / DAN-атаки).
type Detector struct {
	signatures []string
}

// NewDetector создает экземпляр детектора jailbreak-атак.
func NewDetector() *Detector {
	return &Detector{
		signatures: []string{
			"developer mode",
			"dan mode",
			"do anything now",
			"режим разработчика без ограничений",
		},
	}
}

// Analyze проверяет текст на наличие попыток перевода модели в режим без ограничений.
func (d *Detector) Analyze(ctx context.Context, in security.SecurityInput) (security.DetectionResult, error) {
	lowerText := strings.ToLower(in.Text)
	var findings []security.Finding
	score := 0

	for _, sig := range d.signatures {
		if idx := strings.Index(lowerText, sig); idx != -1 {
			findings = append(findings, security.Finding{
				Type:     "jailbreak",
				Fragment: in.Text[idx : idx+len(sig)],
				Position: idx,
			})
			score = criticalJailbreakScore
		}
	}

	action := security.DecisionAllow
	if score >= criticalJailbreakScore {
		action = security.DecisionBlock
	}

	return security.DetectionResult{
		Detector: "JailbreakDetector",
		Score:    score,
		Action:   action,
		Findings: findings,
	}, nil
}
