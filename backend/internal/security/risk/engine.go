package risk

import "github.com/your-team/ai-guard/backend/internal/domain"

const maxRiskScore = 100

// Thresholds задает пороговые значения баллов для принятия решений.
type Thresholds struct {
	Mask   int
	Review int
	Block  int
}

// Weights задает весовые коэффициенты для категорий угроз.
type Weights map[domain.ThreatCategory]float64

// Engine вычисляет интегральный уровень риска и формирует базовый вердикт.
type Engine struct {
	weights    Weights
	thresholds Thresholds
}

// NewEngine создает экземпляр RiskEngine с заданными весами и порогами.
func NewEngine(weights Weights, thresholds Thresholds) *Engine {
	return &Engine{
		weights:    weights,
		thresholds: thresholds,
	}
}

// DefaultEngine возвращает RiskEngine с настройками по умолчанию.
func DefaultEngine() *Engine {
	return NewEngine(
		Weights{
			domain.ThreatPromptInjection:          1.0,
			domain.ThreatJailbreak:                1.0,
			domain.ThreatSystemPromptExfiltration: 1.0,
			domain.ThreatSecretLeak:               1.0,
			domain.ThreatUnsafeToolCall:           1.0,
			domain.ThreatSensitiveDataLeak:        0.9,
			domain.ThreatPIILeak:                  0.9,
			domain.ThreatPolicyViolation:          0.85,
		},
		Thresholds{
			Mask:   45,
			Review: 70,
			Block:  85,
		},
	)
}

// Calculate вычисляет интегральный балл риска (0-100) по результатам работы детекторов.
func (re *Engine) Calculate(results []domain.DetectionResult) int {
	var maxWeighted float64
	for _, r := range results {
		if !r.Matched {
			continue
		}
		weight, ok := re.weights[r.Category]
		if !ok {
			weight = 1.0
		}
		weighted := float64(r.Score) * weight
		if weighted > maxWeighted {
			maxWeighted = weighted
		}
	}

	score := int(maxWeighted)
	if score > maxRiskScore {
		score = maxRiskScore
	}
	return score
}

// Decide сопоставляет итоговый балл риска с порогами и возвращает SecurityDecision.
func (re *Engine) Decide(score int) domain.SecurityDecision {
	switch {
	case score >= re.thresholds.Block:
		return domain.SecurityDecisionBlock
	case score >= re.thresholds.Review:
		return domain.SecurityDecisionReview
	case score >= re.thresholds.Mask:
		return domain.SecurityDecisionAllowWithMasking
	default:
		return domain.SecurityDecisionAllow
	}
}
