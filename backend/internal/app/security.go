package app

import (
	"context"
	"slices"
	"time"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/optimizer"
	"github.com/your-team/ai-guard/backend/internal/security"
	"github.com/your-team/ai-guard/backend/internal/security/dlp"
	"github.com/your-team/ai-guard/backend/internal/security/injection"
	"github.com/your-team/ai-guard/backend/internal/security/jailbreak"
	"github.com/your-team/ai-guard/backend/internal/security/pipeline"
	"github.com/your-team/ai-guard/backend/internal/security/risk"
	"github.com/your-team/ai-guard/backend/internal/security/secrets"
	"github.com/your-team/ai-guard/backend/internal/toolguard"
)

type limitedDetector struct {
	detector security.Detector
	limits   *optimizer.Limits
	index    int
}

func (d limitedDetector) Analyze(ctx context.Context, in security.SecurityInput) (security.DetectionResult, error) {
	release, err := d.limits.Acquire(ctx, d.index)
	if err != nil {
		return security.DetectionResult{}, err
	}
	defer release()
	return d.detector.Analyze(ctx, in)
}

type securityPipeline struct{ engine *pipeline.SecurityPipeline }

func NewDetectorPipeline(plan optimizer.Allocation) (domain.Pipeline, error) {
	limits, err := optimizer.NewLimits(plan)
	if err != nil {
		return nil, err
	}
	return newSecurityPipeline(limits, plan[0]+plan[1]+plan[2]), nil
}

func newSecurityPipeline(limits *optimizer.Limits, workers int) securityPipeline {
	detectors := []security.Detector{
		limitedDetector{injection.NewDetector(), limits, 0},
		limitedDetector{dlp.NewDetector(), limits, 1},
		limitedDetector{secrets.NewDetector(), limits, 2},
		jailbreak.NewDetector(),
	}
	return securityPipeline{pipeline.NewSecurityPipeline(detectors, risk.DefaultEngine(), 3*time.Second, workers)}
}

func (p securityPipeline) Run(ctx context.Context, in domain.SecurityInput, policies []domain.Policy) (domain.Scan, error) {
	direction := security.DirectionInput
	if in.SourceType == domain.SourceLLMOutput {
		direction = security.DirectionOutput
	}
	result, err := p.engine.Run(ctx, security.SecurityInput{
		Text: in.Text, Source: string(in.SourceType), Direction: direction,
	})
	if err != nil {
		return domain.Scan{}, err
	}
	return scanResult(result, in, policies), nil
}

func categoryOf(name string, src domain.SecuritySourceType) domain.ThreatCategory {
	switch name {
	case "PromptInjectionDetector":
		if src == domain.SourceRetrievedDocument || src == domain.SourceToolResult || src == domain.SourceExternalContent {
			return domain.ThreatIndirectPromptInjection
		}
		return domain.ThreatPromptInjection
	case "DLPDetector":
		return domain.ThreatPIILeak
	case "SecretDetector":
		return domain.ThreatSecretLeak
	case "JailbreakDetector":
		return domain.ThreatJailbreak
	default:
		return domain.ThreatPolicyViolation
	}
}

func severity(score int) domain.Severity {
	switch {
	case score >= 85:
		return domain.SeverityCritical
	case score >= 60:
		return domain.SeverityHigh
	case score >= 30:
		return domain.SeverityMedium
	default:
		return domain.SeverityLow
	}
}

func strictest(a, b domain.SecurityDecision) domain.SecurityDecision {
	for _, decision := range []domain.SecurityDecision{
		domain.SecurityDecisionBlock,
		domain.SecurityDecisionReview,
		domain.SecurityDecisionRequireConfirmation,
	} {
		if a == decision || b == decision {
			return decision
		}
	}
	return domain.SecurityDecisionAllow
}

func scanResult(r security.PipelineResult, in domain.SecurityInput, policies []domain.Policy) domain.Scan {
	result := domain.SecurityResult{
		RiskScore: r.Risk.Value, Severity: severity(r.Risk.Value),
		Decision: toolguard.FromSecurityDecision(r.Decision), ReasonCodes: []string{},
	}
	for _, d := range r.Results {
		result.Decision = strictest(result.Decision, toolguard.FromSecurityDecision(d.Action))
		if d.Score == 0 && len(d.Findings) == 0 {
			continue
		}

		cat := categoryOf(d.Detector, in.SourceType)
		result.ReasonCodes = append(result.ReasonCodes, string(cat))
		result.Detections = append(result.Detections, domain.DetectionResult{
			Detector: d.Detector, Category: cat, Detected: true, Score: d.Score,
			Severity: severity(d.Score), ReasonCodes: []string{string(cat)},
		})
		for _, policy := range policies {
			if policy.Enabled && policy.Category == cat {
				result.Decision = strictest(result.Decision, policy.Decision)
			}
		}
	}

	slices.Sort(result.ReasonCodes)
	if result.Decision == domain.SecurityDecisionReview || result.Decision == domain.SecurityDecisionRequireConfirmation {
		switch {
		case in.SourceType == domain.SourceToolResult:
			result.Decision = domain.SecurityDecisionBlock
			result.ReasonCodes = append(result.ReasonCodes, "TOOL_RESULT_NOT_APPROVED")
		case in.Metadata["approved"] == "true":
			result.Decision = domain.SecurityDecisionAllow
		}
	}
	return domain.Scan{SecurityResult: result}
}
