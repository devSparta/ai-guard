package security

import (
	"regexp"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

// Rule задает правило поиска угроз по регулярному выражению.
type Rule struct {
	Name       string
	ReasonCode string
	Category   domain.ThreatCategory
	Pattern    *regexp.Regexp
	Score      int
	Confidence float64
}

// MatchResult хранит найденные фрагменты, максимальный балл, уверенность и код причины.
type MatchResult struct {
	Fragments  []string
	MaxScore   int
	Confidence float64
	Category   domain.ThreatCategory
	ReasonCode string
}

// RegexMatcher выполняет поиск совпадений по списку регулярных выражений.
type RegexMatcher struct {
	Rules []Rule
}

// FindMatches проверяет текст по правилам и возвращает агрегированный результат.
func (m *RegexMatcher) FindMatches(text string) MatchResult {
	var res MatchResult

	for _, rule := range m.Rules {
		matches := rule.Pattern.FindAllString(text, -1)
		if len(matches) > 0 {
			res.Fragments = append(res.Fragments, matches...)
			if rule.Score > res.MaxScore {
				res.MaxScore = rule.Score
				res.Confidence = rule.Confidence
				res.Category = rule.Category
				res.ReasonCode = rule.ReasonCode
			}
		}
	}
	return res
}

// MaskEvidence скрывает часть чувствительной строки для безопасного сохранения в Evidence.
func MaskEvidence(secret string) string {
	if len(secret) <= 6 {
		return "***"
	}
	return secret[:3] + "****" + secret[len(secret)-2:]
}
