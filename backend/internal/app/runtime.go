package app

import (
	"context"

	"github.com/your-team/ai-guard/backend/internal/agent"
	"github.com/your-team/ai-guard/backend/internal/chat"
	"github.com/your-team/ai-guard/backend/internal/database"
	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/llm"
	"github.com/your-team/ai-guard/backend/internal/security/policy"
	"github.com/your-team/ai-guard/backend/internal/toolguard"
	"github.com/your-team/ai-guard/backend/internal/tools"
)

func newRuntime(
	model llm.LLMProvider,
	db database.Store,
	engine domain.Pipeline,
	key []byte,
	fixture bool,
) (*agent.Runtime, error) {
	registry, err := tools.NewDefaultRegistry(
		tools.StoreSource{Store: db.Documents},
		tools.NewMemoryOutbox(),
		[]string{"example.com"},
	)
	if err != nil {
		return nil, err
	}

	cfg := toolguard.DefaultConfig()
	if fixture {
		model = fixtureModel{model}
		cfg.Overrides = map[string]domain.SecurityDecision{"search_documents": domain.SecurityDecisionReview}
	}

	guard, err := toolguard.New(registry, toolguard.SecurityPolicy{Engine: policy.NewEngine()}, cfg)
	if err != nil {
		return nil, err
	}

	scanner := toolScanner{
		PipelineScanner: agent.PipelineScanner{Pipeline: engine, Policies: db.Policies},
		db:              db,
	}
	return agent.New(checkedModel{model}, registry, guard, scanner, agent.Config{StateKey: key})
}

type checkedModel struct{ llm.LLMProvider }

func (m checkedModel) Generate(ctx context.Context, req llm.GenerateRequest) (llm.GenerateResponse, error) {
	conversation := chat.ConversationFrom(ctx)
	if conversation != nil && len(conversation.Pairs) > 0 {
		if len(req.Messages) < 2 || req.Messages[0].Role != llm.RoleSystem {
			return llm.GenerateResponse{}, llm.ErrInvalidRequest
		}
		messages := make([]llm.Message, 0, len(req.Messages)+2*len(conversation.Pairs))
		messages = append(messages, req.Messages[0])
		for _, pair := range conversation.Pairs {
			messages = append(messages,
				llm.Message{Role: llm.RoleUser, Content: pair.Prompt},
				llm.Message{Role: llm.RoleAssistant, Content: pair.Answer},
			)
		}
		req.Messages = append(messages, req.Messages[1:]...)
	}
	response, err := m.LLMProvider.Generate(ctx, req)
	if err != nil {
		return llm.GenerateResponse{}, err
	}

	expected := "stop"
	if response.HasToolCalls() {
		expected = "tool_calls"
		if conversation != nil {
			conversation.UsedTools.Store(true)
		}
	}
	if response.FinishReason != expected {
		return llm.GenerateResponse{}, llm.ErrUnavailable
	}

	return response, nil
}

type toolScanner struct {
	agent.PipelineScanner
	db database.Store
}

func (s toolScanner) Scan(
	ctx context.Context,
	ac domain.AgentContext,
	source domain.SecuritySourceType,
	ref, text string,
) (domain.Scan, error) {
	result, err := s.PipelineScanner.Scan(ctx, ac, source, ref, text)
	if err != nil || !result.Valid() {
		return domain.Scan{}, agent.ErrScan
	}

	actor := domain.Actor{
		User:      domain.User{ID: ac.UserID, Org: ac.OrganizationID, Roles: ac.Roles},
		RequestID: ac.RequestID, TraceID: ac.TraceID,
	}
	if err = s.db.Event(ctx, actor, source, result.SecurityResult); err != nil {
		return domain.Scan{}, err
	}
	return result, nil
}
