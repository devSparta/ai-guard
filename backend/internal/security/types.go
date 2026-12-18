package security

import "context"

type Decision string

const (
	DecisionAllow  Decision = "ALLOW"
	DecisionLog    Decision = "LOG"
	DecisionReview Decision = "REVIEW"
	DecisionBlock  Decision = "BLOCK"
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
	UserID    int64
}

type Finding struct {
	Type     string
	Fragment string
	Position int
}

type DetectionResult struct {
	Detector string
	Score    int
	Action   Decision
	Findings []Finding
}

type RiskScore struct {
	Value      int
	Components map[string]int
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
