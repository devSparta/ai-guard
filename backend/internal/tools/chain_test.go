package tools

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/your-team/ai-guard/backend/internal/llm"
)

// Цепочка, которую будет выполнять агент (без Tool Guard): описания инструментов -> модель ->
// вызов инструмента -> проверка аргументов -> выполнение.
func TestChainWithMockModel(t *testing.T) {
	registry, err := NewDefaultRegistry(newSource(), NewMemoryOutbox(), []string{"example.com"})
	if err != nil {
		t.Fatal(err)
	}
	resp, err := llm.NewMockProvider().Generate(context.Background(), llm.GenerateRequest{
		Messages: []llm.Message{{Role: llm.RoleUser, Content: "call_tool:search_documents договор Ромашка"}},
		Tools:    registry.Specs(actor.Roles),
	})
	if err != nil || !resp.HasToolCalls() {
		t.Fatalf("model did not call a tool: %+v, %v", resp, err)
	}

	call := resp.ToolCalls[0]
	tool, ok := registry.Get(call.Name)
	if !ok {
		t.Fatalf("model called unknown tool %q", call.Name)
	}
	raw, _ := json.Marshal(call.Arguments)
	if err := tool.ValidateArguments(raw); err != nil {
		t.Fatal(err)
	}
	res, err := tool.Execute(context.Background(), ToolInput{Actor: actor, ActionID: call.ID, Arguments: raw})
	if err != nil || !strings.Contains(res.Content, docContract) {
		t.Fatalf("search result: %q, %v", res.Content, err)
	}
}
