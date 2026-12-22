package app

import (
	"context"
	"errors"
	"testing"

	"github.com/your-team/ai-guard/backend/internal/llm"
)

type modelReply struct {
	llm.MockProvider
	response llm.GenerateResponse
}

func (m modelReply) Generate(context.Context, llm.GenerateRequest) (llm.GenerateResponse, error) {
	return m.response, nil
}

func TestIncompleteModelResponse(t *testing.T) {
	for _, response := range []llm.GenerateResponse{
		{FinishReason: "length", Content: "incomplete"},
		{FinishReason: "tool_calls"},
		{FinishReason: "stop", ToolCalls: []llm.ToolCall{{Name: "send_demo_email"}}},
	} {
		model := checkedModel{modelReply{response: response}}
		got, err := model.Generate(context.Background(), llm.GenerateRequest{})
		if !errors.Is(err, llm.ErrUnavailable) || got.HasToolCalls() || got.Content != "" {
			t.Fatal("inconsistent model response accepted")
		}
	}
}
