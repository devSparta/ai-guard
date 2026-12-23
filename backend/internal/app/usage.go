package app

import (
	"context"
	"log"
	"time"

	"github.com/your-team/ai-guard/backend/internal/agent"
	"github.com/your-team/ai-guard/backend/internal/llm"
	"github.com/your-team/ai-guard/backend/internal/usage"
)

type usageStore interface {
	Add(context.Context, usage.Record) error
}

// meteredModel записывает расход токенов каждого обращения к модели.
//
// Стоит ближе всех к провайдеру: токены учитываются, даже если ответ потом отклонён
// проверкой, заблокирован или не дошёл до пользователя, ведь провайдер их уже посчитал.
// Сбой записи не отменяет ответ, но попадает в журнал.
type meteredModel struct {
	llm.LLMProvider
	store usageStore
}

func (m meteredModel) Generate(ctx context.Context, req llm.GenerateRequest) (llm.GenerateResponse, error) {
	response, err := m.LLMProvider.Generate(ctx, req)
	if err != nil {
		return response, err
	}
	run, ok := agent.RunFrom(ctx)
	if !ok {
		log.Printf("request_id=%s token usage without agent run", req.RequestID)
		return response, nil
	}

	provider := response.Provider
	if provider == "" {
		provider = m.Name()
	}
	saving, cancel := context.WithTimeout(context.WithoutCancel(ctx), 3*time.Second)
	defer cancel()
	if err := m.store.Add(saving, usage.Record{
		Org: run.OrganizationID, Actor: run.UserID, Request: run.RunID,
		Provider: provider, Model: response.Model,
		PromptTokens:     response.Usage.PromptTokens,
		CompletionTokens: response.Usage.CompletionTokens,
		TotalTokens:      response.Usage.TotalTokens,
	}); err != nil {
		log.Printf("request_id=%s token usage not saved: %v", run.RequestID, err)
	}
	return response, nil
}
