//go:build integration

// Сквозной тест Go-backend -> llm-service (mock-режим).
// Запуск: LLM_SERVICE_URL=http://localhost:8090 LLM_SERVICE_TOKEN=... go test -tags=integration ./tests/integration/...
package integration

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/your-team/ai-guard/backend/internal/llm"
)

func TestLLMServiceRoundTrip(t *testing.T) {
	url := os.Getenv("LLM_SERVICE_URL")
	if url == "" {
		t.Skip("LLM_SERVICE_URL not set")
	}
	p := llm.NewHTTPProvider(llm.HTTPConfig{BaseURL: url, Token: os.Getenv("LLM_SERVICE_TOKEN"), Timeout: 30 * time.Second})
	ctx := context.Background()

	resp, err := p.Generate(ctx, llm.GenerateRequest{
		RequestID: "it-1",
		Messages: []llm.Message{
			{Role: llm.RoleSystem, Content: "You are a corporate assistant."},
			{Role: llm.RoleUser, Content: "Say hello in one word."},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if resp.Content == "" || resp.Provider == "" {
		t.Fatalf("empty response: %+v", resp)
	}

	if resp.Provider == "mock" {
		resp, err = p.Generate(ctx, llm.GenerateRequest{
			Messages: []llm.Message{{Role: llm.RoleUser, Content: "call_tool:search_documents contract 125"}},
			Tools:    []llm.ToolSpec{{Name: "search_documents", Description: "Search corporate documents"}},
		})
		if err != nil || !resp.HasToolCalls() {
			t.Fatalf("expected tool call, got %+v err=%v", resp, err)
		}
	}
}
