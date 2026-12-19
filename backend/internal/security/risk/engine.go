package risk

import "github.com/your-team/ai-guard/backend/internal/security"

const maxRiskValue = 100

// Thresholds задает пороговые значения баллов для принятия решений.
type Thresholds struct {
	Log    int
	Review int
	Block  int
}

// Weights задает весовые коэффициенты для различных категорий угроз.
type Weights struct {
	Injection       float64
	Jailbreak       float64
	DLP             float64
	Secret          float64
	ToolRisk        float64
	PolicyViolation float64
}

// Engine вычисляет интегральный уровень риска и формирует итоговый вердикт.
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

// DefaultEngine возвращает RiskEngine с рекомендованными настройками по умолчанию.
func DefaultEngine() *Engine {
	return NewEngine(
		Weights{
			Injection:       1.0,
			Jailbreak:       1.0,
			DLP:             0.8,
			Secret:          1.0,
			ToolRisk:        1.0,
			PolicyViolation: 0.9,
		},
		Thresholds{
			Log:    20,
			Review: 50,
			Block:  80,
		},
	)
}

// Calculate агрегирует результаты всех детекторов в единый RiskScore (0-100).
func (re *Engine) Calculate(results []security.DetectionResult) security.RiskScore {
	components := make(map[string]int, len(results))
	var weightedMax float64

	for _, res := range results {
		components[res.Detector] = res.Score
		weight := re.weightForDetector(res.Detector)
		weighted := float64(res.Score) * weight
		if weighted > weightedMax {
			weightedMax = weighted
		}
	}

	finalScore := int(weightedMax)
	if finalScore > maxRiskValue {
		finalScore = maxRiskValue
	}

	return security.RiskScore{
		Value:      finalScore,
		Components: components,
	}
}

// Decide сопоставляет итоговый RiskScore с пороговыми значениями и возвращает Decision.
func (re *Engine) Decide(score security.RiskScore) security.Decision {
	switch {
	case score.Value >= re.thresholds.Block:
		return security.DecisionBlock
	case score.Value >= re.thresholds.Review:
		return security.DecisionReview
	case score.Value >= re.thresholds.Log:
		return security.DecisionLog
	default:
		return security.DecisionAllow
	}
}

func (re *Engine) weightForDetector(detectorName string) float64 {
	switch detectorName {
	case "PromptInjectionDetector":
		return re.weights.Injection
	case "JailbreakDetector":
		return re.weights.Jailbreak
	case "DLPDetector":
		return re.weights.DLP
	case "SecretDetector":
		return re.weights.Secret
	case "ToolRiskDetector":
		return re.weights.ToolRisk
	default:
		return re.weights.PolicyViolation
	}
}
