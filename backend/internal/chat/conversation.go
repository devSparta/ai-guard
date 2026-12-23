package chat

import (
	"context"
	"slices"
	"sync/atomic"
	"time"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

type conversationKey struct{}

type Conversation struct {
	Pairs     []domain.Exchange
	UsedTools atomic.Bool
}

func ConversationFrom(ctx context.Context) *Conversation {
	state, _ := ctx.Value(conversationKey{}).(*Conversation)
	return state
}

func (t *turn) scope() []byte {
	return t.service.digest("history-v1", t.actor.Org, t.actor.ID, t.actor.Roles, t.session, t.policies)
}

func (t *turn) recent(ctx context.Context) ([]domain.Exchange, error) {
	pairs, err := t.service.DB.Conversation(ctx, t.actor, t.session, t.scope())
	if err != nil {
		return nil, err
	}
	remaining := 8192
	for i, p := range pairs {
		remaining -= len(p.Prompt) + len(p.Answer)
		if remaining < 0 {
			pairs = pairs[:i]
			break
		}
	}
	slices.Reverse(pairs)
	return pairs, nil
}

func (t *turn) verifyHistory(ctx context.Context, pairs []domain.Exchange) error {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	for _, pair := range pairs {
		for _, item := range []struct {
			source domain.SecuritySourceType
			text   string
		}{{domain.SourceUserInput, pair.Prompt}, {domain.SourceLLMOutput, pair.Answer}} {
			input := domain.SecurityInput{
				RequestID: t.actor.RequestID, TraceID: t.actor.TraceID, UserID: t.actor.ID,
				SessionID: t.session, SourceType: item.source, Text: item.text,
				Metadata: map[string]string{"role": t.actor.Roles[0], "history": "true"},
			}
			scan, err := t.service.Pipeline.Run(ctx, input, t.policies)
			if err != nil || ctx.Err() != nil || !scan.Valid() {
				return ErrScan
			}
			if scan.Decision != domain.SecurityDecisionAllow || len(scan.ReasonCodes) > 0 {
				return domain.ErrConflict
			}
		}
	}
	return nil
}
