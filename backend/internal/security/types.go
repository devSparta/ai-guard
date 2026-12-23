package security

import (
	"context"
	"regexp"
)

type Decision string

const (
	DecisionAllow   Decision = "ALLOW"
	DecisionLog     Decision = "LOG"
	DecisionConfirm Decision = "CONFIRM"
	DecisionReview  Decision = "REVIEW"
	DecisionBlock   Decision = "BLOCK"
)

type Direction string

const (
	DirectionInput  Direction = "INPUT"
	DirectionOutput Direction = "OUTPUT"
)

type SecurityInput struct {
	Text      string
	Source    string
	Direction Direction
	UserID    string // UUID пользователя, как в остальном backend
}

type Finding struct {
	Type     string
	Fragment string
	Position int
}

type DetectionResult struct {
	Detector string
	Score    int // Оценка риска от 0 до 100
	Action   Decision
	Findings []Finding
}

type RiskScore struct {
	Value      int            // Итоговый балл от 0 до 100
	Components map[string]int // Баллы по каждому детектору
}

type PipelineResult struct {
	Results    []DetectionResult
	Risk       RiskScore
	Decision   Decision
	MaskedText string
}

type Detector interface {
	Analyze(ctx context.Context, in SecurityInput) (DetectionResult, error)
}

type Rule struct {
	Name    string
	Pattern *regexp.Regexp
	Score   int
}

type RegexMatcher struct {
	Rules []Rule
}

func (m *RegexMatcher) FindMatches(text string) ([]Finding, int) {
	var findings []Finding
	maxScore := 0

	for _, rule := range m.Rules {
		locs := rule.Pattern.FindAllStringIndex(text, -1)
		for _, loc := range locs {
			findings = append(findings, Finding{
				Type:     rule.Name,
				Fragment: text[loc[0]:loc[1]],
				Position: loc[0],
			})
			if rule.Score > maxScore {
				maxScore = rule.Score
			}
		}
	}
	return findings, maxScore
}
