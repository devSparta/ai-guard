package risk

import "github.com/your-team/ai-guard/backend/internal/domain"

const maxRiskScore = 100

// Thresholds задает обоснованные пороговые значения баллов риска (0–100):
//   - 0..59: штатный безопасный запрос (ALLOW);
//   - 60..84: подозрительная активность или обнаружение ПДн (DLP) — требуется ручная проверка (REVIEW);
//   - 85..100: критическая угроза (Prompt Injection, Jailbreak, утечка секретов) — немедленная блокировка (BLOCK).
type Thresholds struct {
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

// DefaultEngine возвращает RiskEngine с калиброванными весами и порогами.
func DefaultEngine() *Engine {
	return NewEngine(
		Weights{
			domain.ThreatPromptInjection:          1.0,
			domain.ThreatIndirectPromptInjection:  1.0,
			domain.ThreatJailbreak:                1.0,
			domain.ThreatSystemPromptExfiltration: 1.0,
			domain.ThreatSecretLeak:               1.0,
			domain.ThreatUnsafeToolCall:           1.0,
			domain.ThreatSensitiveDataLeak:        0.95,
			domain.ThreatPIILeak:                  0.90,
			domain.ThreatPolicyViolation:          0.85,
		},
		Thresholds{
			Review: 54, // Срабатывает на email (60*0.9=54), телефон (65*0.9=58), карту (80*0.95=76)
			Block:  85, // Срабатывает на Prompt Injection (85), Jailbreak (90), Secrets (90-100)
		},
	)
}

// Calculate вычисляет интегральный балл риска (0-100) с учётом уверенности детектора.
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
	default:
		return domain.SecurityDecisionAllow
	}
}
