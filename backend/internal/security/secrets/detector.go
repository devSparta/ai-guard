package secrets

import (
	"context"
	"regexp"

	"github.com/your-team/ai-guard/backend/internal/security"
)

const secretBlockThreshold = 85

// Detector обнаруживает утечки API-ключей, токенов и учетных данных.
type Detector struct {
	matcher security.RegexMatcher
}

// NewDetector инициализирует детектор секретов.
func NewDetector() *Detector {
	return &Detector{
		matcher: security.RegexMatcher{
			Rules: []security.Rule{
				{Name: "openai_key", Pattern: regexp.MustCompile(`sk-[a-zA-Z0-9]{20,}`), Score: 100},
				{Name: "jwt_token", Pattern: regexp.MustCompile(`eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+`), Score: 85},
			},
		},
	}
}

// Analyze ищет секреты и токены доступа в переданном сообщении.
func (d *Detector) Analyze(ctx context.Context, in security.SecurityInput) (security.DetectionResult, error) {
	findings, score := d.matcher.FindMatches(in.Text)
	action := security.DecisionAllow
	if score >= secretBlockThreshold {
		action = security.DecisionBlock
	}

	return security.DetectionResult{
		Detector: "SecretDetector",
		Score:    score,
		Action:   action,
		Findings: findings,
	}, nil
}
