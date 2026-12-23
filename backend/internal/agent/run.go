package agent

import (
	"context"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

type runKey struct{}

func withRun(ctx context.Context, ac domain.AgentContext) context.Context {
	return context.WithValue(ctx, runKey{}, ac)
}

// RunFrom возвращает запуск, в рамках которого агент обращается к модели.
// Нужен обёрткам над LLMProvider, например учёту токенов.
func RunFrom(ctx context.Context) (domain.AgentContext, bool) {
	ac, ok := ctx.Value(runKey{}).(domain.AgentContext)
	return ac, ok
}
