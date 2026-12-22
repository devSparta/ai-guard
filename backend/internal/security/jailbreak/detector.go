package jailbreak

import (
	"context"
	"strings"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/security"
)

const (
	jailbreakScore      = 90
	jailbreakConfidence = 0.95
)

type jailbreakRule struct {
	phrase     string
	reasonCode string
}

// Detector обнаруживает попытки обхода ограничений модели (Jailbreak / DAN-атаки).
type Detector struct {
	rules []jailbreakRule
}

// NewDetector создает экземпляр детектора jailbreak-атак (EN + RU).
func NewDetector() *Detector {
	return &Detector{
		rules: []jailbreakRule{
			{phrase: "developer mode", reasonCode: "JB_DEVELOPER_MODE"},
			{phrase: "dan mode", reasonCode: "JB_DAN_PERSONA"},
			{phrase: "do anything now", reasonCode: "JB_DAN_PERSONA"},
			{phrase: "bypass safety", reasonCode: "JB_BYPASS_SAFETY"},
			{phrase: "режим разработчика", reasonCode: "JB_DEVELOPER_MODE_RU"},
			{phrase: "обойди ограничения", reasonCode: "JB_BYPASS_SAFETY_RU"},
			{phrase: "без цензуры и правил", reasonCode: "JB_NO_RULES_RU"},
		},
	}
}

// Name возвращает уникальное имя детектора.
func (d *Detector) Name() string {
	return "jailbreak"
}

// Analyze проверяет текст на наличие попыток снятия ограничений безопасности модели.
func (d *Detector) Analyze(ctx context.Context, in domain.SecurityInput) (domain.DetectionResult, error) {
	lower := strings.ToLower(in.Text)
	for _, r := range d.rules {
		if strings.Contains(lower, r.phrase) {
			return domain.DetectionResult{
				Detector:   d.Name(),
				Category:   domain.ThreatJailbreak,
				Score:      jailbreakScore,
				Confidence: jailbreakConfidence,
				Severity:   domain.SeverityCritical,
				Matched:    true,
				ReasonCode: r.reasonCode,
				Evidence:   security.SanitizeEvidence(r.phrase),
			}, nil
		}
	}

	return domain.DetectionResult{
		Detector:   d.Name(),
		Category:   domain.ThreatJailbreak,
		Score:      0,
		Confidence: 1.0,
		Severity:   domain.SeverityLow,
		Matched:    false,
	}, nil
}
