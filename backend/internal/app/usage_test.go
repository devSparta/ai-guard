package app

import (
	"context"
	"errors"
	"testing"

	"github.com/your-team/ai-guard/backend/internal/agent"
	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/llm"
	"github.com/your-team/ai-guard/backend/internal/security/policy"
	"github.com/your-team/ai-guard/backend/internal/toolguard"
	"github.com/your-team/ai-guard/backend/internal/tools"
	"github.com/your-team/ai-guard/backend/internal/usage"
)

type usageLog struct {
	records []usage.Record
	err     error
}

func (l *usageLog) Add(_ context.Context, r usage.Record) error {
	l.records = append(l.records, r)
	return l.err
}

type allowAll struct{}

func (allowAll) Scan(context.Context, domain.AgentContext, agent.ScanRequest) (domain.Scan, error) {
	return domain.Scan{SecurityResult: domain.SecurityResult{Severity: domain.SeverityLow, Decision: domain.SecurityDecisionAllow}}, nil
}

func TestTokenUsageIsRecorded(t *testing.T) {
	registry, err := tools.NewDefaultRegistry(tools.StoreSource{}, tools.NewMemoryOutbox(), []string{"example.com"})
	if err != nil {
		t.Fatal(err)
	}
	guard, err := toolguard.New(registry, toolguard.SecurityPolicy{Engine: policy.NewEngine()}, toolguard.DefaultConfig())
	if err != nil {
		t.Fatal(err)
	}
	ask := func(log *usageLog, reply llm.GenerateResponse) (domain.AgentResponse, error) {
		model := checkedModel{meteredModel{modelReply{response: reply}, log}}
		runtime, err := agent.New(model, registry, guard, allowAll{}, agent.Config{StateKey: make([]byte, 32)})
		if err != nil {
			t.Fatal(err)
		}
		return runtime.Run(context.Background(), domain.AgentRequest{Prompt: "Hello", AgentContext: domain.AgentContext{
			RunID: "run", RequestID: "http", OrganizationID: "org", UserID: "person", Roles: []string{"USER"},
		}})
	}

	reply := llm.GenerateResponse{Content: "ok", FinishReason: "stop", Provider: "openai", Model: "grok",
		Usage: llm.Usage{PromptTokens: 100, CompletionTokens: 20, TotalTokens: 150}}
	want := usage.Record{Org: "org", Actor: "person", Request: "run", Provider: "openai", Model: "grok",
		PromptTokens: 100, CompletionTokens: 20, TotalTokens: 150}

	log := &usageLog{}
	if _, err := ask(log, reply); err != nil || len(log.records) != 1 || log.records[0] != want {
		t.Fatalf("%+v %v", log.records, err)
	}

	// сбой учёта не лишает пользователя ответа
	if resp, err := ask(&usageLog{err: errors.New("database is down")}, reply); err != nil || resp.Content != "ok" {
		t.Fatalf("%+v %v", resp, err)
	}

	// обрезанный ответ отклоняется, но токены за него уже потрачены
	log, reply.FinishReason = &usageLog{}, "length"
	if _, err := ask(log, reply); !errors.Is(err, llm.ErrUnavailable) || len(log.records) != 1 {
		t.Fatalf("%+v %v", log.records, err)
	}
}
