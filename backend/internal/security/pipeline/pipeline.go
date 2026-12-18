package pipeline

import (
	"context"
	"strings"
	"sync"

	"ai-guard/internal/security"
)

type SecurityPipeline struct {
	detectors []security.Detector
}

func NewSecurityPipeline(detectors []security.Detector) *SecurityPipeline {
	return &SecurityPipeline{detectors: detectors}
}

func (p *SecurityPipeline) Run(ctx context.Context, in security.SecurityInput) (security.PipelineResult, error) {
	var wg sync.WaitGroup
	var mu sync.Mutex
	var results []security.DetectionResult

	for _, d := range p.detectors {
		wg.Add(1)
		go func(det security.Detector) {
			defer wg.Done()
			res, err := det.Analyze(ctx, in)
			if err == nil {
				mu.Lock()
				results = append(results, res)
				mu.Unlock()
			}
		}(d)
	}
	wg.Wait()

	var maxWeighted float64
	masked := in.Text
	for _, r := range results {
		weight := 1.0
		if r.Detector == "DLPDetector" {
			weight = 0.8
			for _, f := range r.Findings {
				masked = strings.ReplaceAll(masked, f.Fragment, "[REDACTED]")
			}
		} else if r.Detector == "SecretDetector" {
			for _, f := range r.Findings {
				masked = strings.ReplaceAll(masked, f.Fragment, "[REDACTED]")
			}
		}
		if float64(r.Score)*weight > maxWeighted {
			maxWeighted = float64(r.Score) * weight
		}
	}

	total := int(maxWeighted)
	if total > 100 {
		total = 100
	}

	dec := security.DecisionAllow
	if total >= 80 {
		dec = security.DecisionBlock
	} else if total >= 50 {
		dec = security.DecisionReview
	} else if total >= 20 {
		dec = security.DecisionLog
	}

	return security.PipelineResult{
		Results:    results,
		Risk:       security.RiskScore{Value: total},
		Decision:   dec,
		MaskedText: masked,
	}, nil
}
