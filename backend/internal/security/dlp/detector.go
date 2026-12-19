package dlp

import (
	"context"
	"regexp"

	"github.com/your-team/ai-guard/backend/internal/security"
)

// Detector выявляет утечки персональных и финансовых данных (банковские карты, email).
type Detector struct {
	matcher security.RegexMatcher
}

// NewDetector инициализирует DLP-детектор с набором правил для ПДн.
func NewDetector() *Detector {
	return &Detector{
		matcher: security.RegexMatcher{
			Rules: []security.Rule{
				{Name: "bank_card", Pattern: regexp.MustCompile(`\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b`), Score: 85},
				{Name: "email", Pattern: regexp.MustCompile(`[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}`), Score: 60},
			},
		},
	}
}

// Analyze сканирует текст на наличие конфиденциальных данных.
func (d *Detector) Analyze(ctx context.Context, in security.SecurityInput) (security.DetectionResult, error) {
	findings, score := d.matcher.FindMatches(in.Text)
	action := security.DecisionAllow
	if score > 0 {
		action = security.DecisionReview
	}

	return security.DetectionResult{
		Detector: "DLPDetector",
		Score:    score,
		Action:   action,
		Findings: findings,
	}, nil
}
