package dlp

import (
	"context"
	"regexp"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/security"
)

// Detector выявляет утечки персональных и финансовых данных (ПДн).
type Detector struct {
	matcher security.RegexMatcher
}

// NewDetector инициализирует DLP-детектор с правилами для банковских карт, СНИЛС, телефонов и email.
func NewDetector() *Detector {
	return &Detector{
		matcher: security.RegexMatcher{
			Rules: []security.Rule{
				{
					Name:       "bank_card",
					ReasonCode: "DLP_BANK_CARD",
					Category:   domain.ThreatSensitiveDataLeak,
					Pattern:    regexp.MustCompile(`\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b`),
					Score:      80,
					Confidence: 0.92,
				},
				{
					Name:       "snils",
					ReasonCode: "DLP_RU_SNILS",
					Category:   domain.ThreatPIILeak,
					Pattern:    regexp.MustCompile(`\b\d{3}-\d{3}-\d{3}[- ]\d{2}\b`),
					Score:      80,
					Confidence: 0.94,
				},
				{
					Name:       "ru_phone",
					ReasonCode: "DLP_RU_PHONE",
					Category:   domain.ThreatPIILeak,
					Pattern:    regexp.MustCompile(`(?:\+7|8)[- ]?\(?\d{3}\)?[- ]?\d{3}[- ]?\d{2}[- ]?\d{2}\b`),
					Score:      65,
					Confidence: 0.86,
				},
				{
					Name:       "email",
					ReasonCode: "DLP_EMAIL_ADDRESS",
					Category:   domain.ThreatPIILeak,
					Pattern:    regexp.MustCompile(`[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}`),
					Score:      60,
					Confidence: 0.90,
				},
			},
		},
	}
}

// Name возвращает уникальное имя детектора.
func (d *Detector) Name() string {
	return "dlp"
}

// Analyze сканирует текст на наличие конфиденциальных данных и ПДн.
func (d *Detector) Analyze(ctx context.Context, in domain.SecurityInput) (domain.DetectionResult, error) {
	match := d.matcher.FindMatches(in.Text)
	if len(match.Fragments) == 0 {
		return domain.DetectionResult{
			Detector:   d.Name(),
			Category:   domain.ThreatPIILeak,
			Score:      0,
			Confidence: 1.0,
			Severity:   domain.SeverityLow,
			Matched:    false,
		}, nil
	}

	return domain.DetectionResult{
		Detector:   d.Name(),
		Category:   match.Category,
		Score:      match.MaxScore,
		Confidence: match.Confidence,
		Severity:   domain.SeverityHigh,
		Matched:    true,
		ReasonCode: match.ReasonCode,
		Evidence:   security.SanitizeEvidence(match.Fragments[0]),
		Matches:    match.Fragments,
	}, nil
}
