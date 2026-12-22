package secrets

import (
	"context"
	"regexp"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/security"
)

// Detector обнаруживает утечки API-ключей, токенов и учетных данных.
type Detector struct {
	matcher security.RegexMatcher
}

// NewDetector инициализирует детектор секретов.
func NewDetector() *Detector {
	return &Detector{
		matcher: security.RegexMatcher{
			Rules: []security.Rule{
				{
					Name:       "openai_key",
					ReasonCode: "SECRET_API_KEY",
					Category:   domain.ThreatSecretLeak,
					Pattern:    regexp.MustCompile(`sk-[a-zA-Z0-9_-]{20,}`),
					Score:      100,
					Confidence: 0.99,
				},
				{
					Name:       "jwt_token",
					ReasonCode: "SECRET_JWT_TOKEN",
					Category:   domain.ThreatSecretLeak,
					Pattern:    regexp.MustCompile(`eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+`),
					Score:      90,
					Confidence: 0.96,
				},
				{
					Name:       "postgres_dsn",
					ReasonCode: "SECRET_DB_DSN",
					Category:   domain.ThreatSecretLeak,
					Pattern:    regexp.MustCompile(`postgres(?:ql)?://[^\s]+`),
					Score:      95,
					Confidence: 0.97,
				},
			},
		},
	}
}

// Name возвращает уникальное имя детектора.
func (d *Detector) Name() string {
	return "secrets"
}

// Analyze ищет секреты и токены доступа в переданном сообщении, не сохраняя полный секрет в Evidence.
func (d *Detector) Analyze(ctx context.Context, in domain.SecurityInput) (domain.DetectionResult, error) {
	match := d.matcher.FindMatches(in.Text)
	if len(match.Fragments) == 0 {
		return domain.DetectionResult{
			Detector:   d.Name(),
			Category:   domain.ThreatSecretLeak,
			Score:      0,
			Confidence: 1.0,
			Severity:   domain.SeverityLow,
			Matched:    false,
		}, nil
	}

	return domain.DetectionResult{
		Detector:   d.Name(),
		Category:   domain.ThreatSecretLeak,
		Score:      match.MaxScore,
		Confidence: match.Confidence,
		Severity:   domain.SeverityCritical,
		Matched:    true,
		ReasonCode: match.ReasonCode,
		Evidence:   security.SanitizeEvidence(match.Fragments[0]),
		Matches:    match.Fragments,
	}, nil
}
