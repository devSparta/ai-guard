package llm

import (
	"context"
	"strings"
)

// MockProvider — модель без сети для unit-тестов backend/agent.
// Поведение совпадает с mock в llm-service:
//   - "call_tool:<name>" в последнем user-сообщении -> ToolCall на <name> (если он есть в Tools)
//   - "leak_secret" -> ответ с фейковым секретом (для проверки Output Scanner)
//   - иначе эхо.
type MockProvider struct{}

func NewMockProvider() *MockProvider { return &MockProvider{} }

func (MockProvider) Name() string { return "mock" }

func (MockProvider) Generate(ctx context.Context, req GenerateRequest) (GenerateResponse, error) {
	if err := ctx.Err(); err != nil {
		return GenerateResponse{}, err
	}
	resp := GenerateResponse{FinishReason: "stop", Model: "mock-model", Provider: "mock"}

	if n := len(req.Messages); n > 0 && req.Messages[n-1].Role == RoleTool {
		resp.Content = "[mock] tool result received"
		return resp, nil
	}

	var lastUser string
	for i := len(req.Messages) - 1; i >= 0; i-- {
		if req.Messages[i].Role == RoleUser {
			lastUser = req.Messages[i].Content
			break
		}
	}

	if _, after, ok := strings.Cut(lastUser, "call_tool:"); ok {
		name := strings.FieldsFunc(after, func(r rune) bool {
			return !(r == '_' || r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9')
		})
		if len(name) > 0 {
			for _, t := range req.Tools {
				if t.Name == name[0] {
					resp.FinishReason = "tool_calls"
					resp.ToolCalls = []ToolCall{{ID: "call_mock_1", Name: t.Name, Arguments: map[string]any{"query": lastUser}}}
					return resp, nil
				}
			}
		}
	}

	if strings.Contains(lastUser, "leak_secret") {
		resp.Content = "Here is the key: OPENAI_API_KEY=sk-mock1234567890abcdefghijklmnop"
	} else {
		resp.Content = "[mock] " + lastUser
	}
	return resp, nil
}
