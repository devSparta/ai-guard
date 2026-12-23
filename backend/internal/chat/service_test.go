package chat_test

import (
	"context"
	"testing"

	"github.com/your-team/ai-guard/backend/internal/app"
	"github.com/your-team/ai-guard/backend/internal/chat"
	"github.com/your-team/ai-guard/backend/internal/database"
	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/llm"
)

type repo struct {
	chat.Repository
	events []domain.SecuritySourceType
}

func (*repo) Reserve(context.Context, domain.Actor, string, string, []byte) (database.Job, error) {
	return database.Job{ID: "test"}, nil
}

func (*repo) Finish(context.Context, domain.Actor, database.Job,
	*domain.Reply, string, []byte, bool) error {
	return nil
}

func (*repo) Release(context.Context, domain.Actor, database.Job)       {}
func (*repo) Policies(context.Context, string) ([]domain.Policy, error) { return nil, nil }
func (r *repo) Event(
	_ context.Context,
	_ domain.Actor,
	s domain.SecuritySourceType,
	_ domain.SecurityResult,
) error {
	r.events = append(r.events, s)
	return nil
}

type model struct {
	domain.AgentRuntime
	llm.LLMProvider
	calls int
	last  string
}

func (m *model) Run(ctx context.Context, req domain.AgentRequest) (domain.AgentResponse, error) {
	m.calls++
	m.last = req.Prompt
	if m.last == "tool" {
		return domain.AgentResponse{Status: domain.AgentBlocked, Security: &domain.SecurityResult{
			Decision: domain.SecurityDecisionBlock, Severity: domain.SeverityHigh,
		}}, nil
	}

	r, err := m.LLMProvider.Generate(ctx, llm.GenerateRequest{
		Messages: []llm.Message{{Role: llm.RoleUser, Content: req.Prompt}},
	})
	return domain.AgentResponse{Status: domain.AgentCompleted, Content: r.Content}, err
}

func TestChatBoundaries(t *testing.T) {
	for _, tc := range []struct {
		text, decision, last string
		calls, events        int
	}{
		{"[demo:block]", "BLOCK", "", 0, 1},
		{"[demo:review]", "REVIEW", "", 0, 1},
		{"[demo:confirm]", "REQUIRE_CONFIRMATION", "", 0, 1},
		{"Hello", "ALLOW", "Hello", 1, 2},
		{"leak_secret", "BLOCK", "leak_secret", 1, 2},
		{"tool", "BLOCK", "tool", 1, 2},
	} {
		t.Run(tc.text, func(t *testing.T) {
			model := &model{LLMProvider: llm.NewMockProvider()}
			db := &repo{}
			cipher, err := chat.NewCheckpointCipher(make([]byte, 32))
			if err != nil {
				t.Fatal(err)
			}
			service := chat.Service{Checkpoints: cipher, Agent: model, Pipeline: app.Fixture{}, DB: db}

			actor := domain.Actor{User: domain.User{Roles: []string{"USER"}}}
			input := domain.MessageInput{Content: tc.text}
			reply, err := service.HandleMessage(context.Background(), actor, "s", input)
			if err != nil {
				t.Fatal(err)
			}

			if model.last != tc.last || model.calls != tc.calls {
				t.Errorf(
					"model received %q (%d calls), want %q (%d calls)",
					model.last, model.calls, tc.last, tc.calls,
				)
			}

			if len(db.events) != tc.events {
				t.Errorf("got %d events, want %d", len(db.events), tc.events)
			}

			if string(reply.Security.Decision) != tc.decision {
				t.Errorf("got decision %q, want %q", reply.Security.Decision, tc.decision)
			}

			if tc.decision == "BLOCK" && reply.Message != nil {
				t.Error("blocked response contained a message")
			}
		})
	}
}
