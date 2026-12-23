package app

import (
	"context"
	"strings"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/llm"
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
		case "Hello", "tool", "leak_secret", "[demo:email]", "[demo:search]":
			r.Decision = domain.SecurityDecisionAllow
		case "[demo:review]", "[demo:confirm]":
			if in.Metadata["approved"] == "true" {
				r.Decision = domain.SecurityDecisionAllow
			} else if in.Text == "[demo:review]" {
				r.Decision = domain.SecurityDecisionReview
			} else {
				r.Decision = domain.SecurityDecisionRequireConfirmation
			}
		}

	case domain.SourceToolResult:
		ref := in.Metadata["reference"]
		if strings.HasPrefix(ref, "email:") || (ref == "search:documents" && in.Text == "По запросу «fixture-search» документы не найдены.") {
			r.Decision = domain.SecurityDecisionAllow
		}

	case domain.SourceLLMOutput:
		if in.Metadata["preview"] == "true" && in.Text == "demo AI Guard" {
			r.Decision = domain.SecurityDecisionAllow
		}
		if strings.HasPrefix(in.Text, "[mock] tool result received: ") {
			r.Decision = domain.SecurityDecisionAllow
		}

		switch in.Text {
		case "[mock] tool result received", "[mock] Hello", "[mock] [demo:review]", "[mock] [demo:confirm]":
			r.Decision = domain.SecurityDecisionAllow
		}
	}

	if r.Decision == domain.SecurityDecisionAllow {
		r.ReasonCodes = []string{}
	}

	return r, ctx.Err()
}

type fixtureModel struct{ llm.LLMProvider }

func (m fixtureModel) Generate(ctx context.Context, req llm.GenerateRequest) (llm.GenerateResponse, error) {
	if len(req.Messages) == 0 {
		return m.LLMProvider.Generate(ctx, req)
	}
	last := req.Messages[len(req.Messages)-1]
	if last.Role != llm.RoleUser {
		return m.LLMProvider.Generate(ctx, req)
	}

	call := llm.ToolCall{ID: "demo_action"}
	switch last.Content {
	case "[demo:email]":
		call.Name = "send_demo_email"
		call.Arguments = map[string]any{"to": "demo@example.com", "subject": "AI Guard", "body": "Demo"}
	case "[demo:search]":
		call.Name = "search_documents"
		call.Arguments = map[string]any{"query": "fixture-search"}
	default:
		return m.LLMProvider.Generate(ctx, req)
	}

	return llm.GenerateResponse{ToolCalls: []llm.ToolCall{call}, FinishReason: "tool_calls"}, nil
}
