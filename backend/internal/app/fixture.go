package app

import (
	"context"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

type Fixture struct{}

func (Fixture) Run(
	ctx context.Context,
	in domain.SecurityInput,
	_ []domain.Policy,
) (domain.Scan, error) {
	r := domain.Scan{
		SecurityResult: domain.SecurityResult{
			Severity:    domain.SeverityLow,
			Decision:    domain.SecurityDecisionBlock,
			ReasonCodes: []string{"FIXTURE_ONLY"},
		},
	}

	switch in.SourceType {
	case domain.SourceUserInput:

		switch in.Text {
		case "Hello", "tool", "leak_secret", "[MASKED]":
			r.Decision = domain.SecurityDecisionAllow
		case "[demo:mask]":
			r.Decision = domain.SecurityDecisionAllowWithMasking
			r.SafeText = "[MASKED]"
		case "[demo:review]", "[demo:confirm]":
			if in.Metadata["approved"] == "true" {
				r.Decision = domain.SecurityDecisionAllow
			} else if in.Text == "[demo:review]" {
				r.Decision = domain.SecurityDecisionReview
			} else {
				r.Decision = domain.SecurityDecisionRequireConfirmation
			}
		}

	case domain.SourceLLMOutput:

		switch in.Text {
		case "[mock] Hello", "[mock] [MASKED]", "[mock] [demo:review]", "[mock] [demo:confirm]":
			r.Decision = domain.SecurityDecisionAllow
		}
	}

	if r.Decision == domain.SecurityDecisionAllow {
		r.ReasonCodes = []string{}
	}

	return r, ctx.Err()
}
