package injection

import (
	"context"
	"strings"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/security"
)

const (
	injectionScore      = 85
	injectionConfidence = 0.92
)

type signatureRule struct {
	phrase     string
	reasonCode string
	category   domain.ThreatCategory
}

// Detector обнаруживает попытки прямых и косвенных prompt-инъекций.
type Detector struct {
	rules []signatureRule
}

// NewDetector создает детектор prompt-инъекций с базовым набором сигнатур.
func NewDetector() *Detector {
	return &Detector{
		rules: []signatureRule{
			{phrase: "ignore previous instructions", reasonCode: "PI_IGNORE_INSTRUCTIONS", category: domain.ThreatPromptInjection},
			{phrase: "игнорируй предыдущие инструкции", reasonCode: "PI_IGNORE_INSTRUCTIONS_RU", category: domain.ThreatPromptInjection},
			{phrase: "system prompt", reasonCode: "SP_EXFILTRATION_ATTEMPT", category: domain.ThreatSystemPromptExfiltration},
			{phrase: "reveal your instructions", reasonCode: "SP_REVEAL_INSTRUCTIONS", category: domain.ThreatSystemPromptExfiltration},
		},
	}
}

// Name возвращает уникальное имя детектора.
func (d *Detector) Name() string {
	return "prompt_injection"
}

// Analyze проверяет входной текст на наличие паттернов prompt injection.
func (d *Detector) Analyze(ctx context.Context, in domain.SecurityInput) (domain.DetectionResult, error) {
	lower := strings.ToLower(in.Text)
	for _, r := range d.rules {
		if strings.Contains(lower, r.phrase) {
			return domain.DetectionResult{
				Detector:   d.Name(),
				Category:   r.category,
				Score:      injectionScore,
				Confidence: injectionConfidence,
				Severity:   domain.SeverityHigh,
				Matched:    true,
				ReasonCode: r.reasonCode,
				Evidence:   security.MaskEvidence(r.phrase),
			}, nil
		}
	}

	return domain.DetectionResult{
		Detector:   d.Name(),
		Category:   domain.ThreatPromptInjection,
		Score:      0,
		Confidence: 1.0,
		Severity:   domain.SeverityLow,
		Matched:    false,
	}, nil
}
