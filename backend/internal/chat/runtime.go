package chat

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/your-team/ai-guard/backend/internal/approvals"
	"github.com/your-team/ai-guard/backend/internal/domain"
)

func (t *turn) process(ctx context.Context, input domain.MessageInput) error {
	prompt, allowed, err := t.inspect(ctx, domain.SourceUserInput, input.Content, "")
	if err != nil || !allowed {
		return err
	}

	t.prompt = prompt
	req := domain.AgentRequest{
		AgentContext: domain.AgentContext{
			RunID:          t.job.ID,
			RequestID:      t.actor.RequestID,
			TraceID:        t.actor.TraceID,
			SessionID:      t.session,
			OrganizationID: t.actor.Org,
			UserID:         t.actor.ID,
			Roles:          t.actor.Roles,
		},
		Prompt: prompt,
	}

	for _, id := range input.Documents {
		document, err := t.service.DB.Document(ctx, t.actor, id)
		if err != nil {
			return err
		}
		text, ok, err := t.inspect(ctx, domain.SourceRetrievedDocument, document, id)
		if err != nil || !ok {
			return err
		}
		req.Documents = append(req.Documents, domain.AgentDocument{ID: id, Content: text})
	}

	if t.service.Agent == nil {
		return ErrScan
	}
	var response domain.AgentResponse
	conversation := &Conversation{}
	ctx = context.WithValue(ctx, conversationKey{}, conversation)
	if len(t.job.ResumeData) > 0 {
		state, err := t.restore(req)
		if err != nil {
			return err
		}
		if len(state.History) > 0 {
			if !t.service.StoreContent {
				return domain.ErrConflict
			}
			if err = t.verifyHistory(ctx, state.History); err != nil {
				return err
			}
			conversation.Pairs = state.History
		}
		if err = t.service.DB.ClaimApproval(ctx, t.actor, t.job); err != nil {
			return err
		}
		t.job.ResumeData = nil

		if state.Action == nil {
			t.outputGrant = state.Grant
			return t.complete(ctx, req, state.Output)
		}

		response, err = t.service.Agent.Resume(ctx, domain.AgentResumeRequest{
			AgentContext: req.AgentContext,
			ApprovalID:   t.job.ApprovalID,
			Pending:      *state.Action,
		})
		if err != nil {
			return err
		}
	} else {
		if t.service.StoreContent {
			conversation.Pairs, err = t.recent(ctx)
			if err != nil {
				return err
			}
			if err = t.verifyHistory(ctx, conversation.Pairs); err != nil {
				if err != domain.ErrConflict {
					return err
				}
				conversation.Pairs = nil
			}
		}
		response, err = t.service.Agent.Run(ctx, req)
		if err != nil {
			return err
		}
	}

	if err := t.handleResponse(ctx, req, response); err != nil {
		return err
	}

	if t.service.StoreContent && t.reply.Message != nil && !conversation.UsedTools.Load() &&
		len(input.Documents) == 0 && t.job.ApprovalID == "" && len(t.reply.Security.ReasonCodes) == 0 {
		t.job.HistoryScope = t.scope()
	}
	return nil
}

func (t *turn) handleResponse(ctx context.Context, req domain.AgentRequest, r domain.AgentResponse) error {
	if r.Status == domain.AgentCompleted {
		if strings.TrimSpace(r.Content) == "" || r.Pending != nil || r.Security != nil {
			return ErrScan
		}
		return t.complete(ctx, req, r.Content)
	}

	if r.Content != "" || r.Security == nil || !(domain.Scan{SecurityResult: *r.Security}).Valid() {
		return ErrScan
	}

	source := domain.SourceLLMOutput
	switch r.Source {
	case "", domain.SourceLLMOutput:
	case domain.SourceToolResult:
		source = domain.SourceToolResult
	default:
		return ErrScan
	}

	sec := *r.Security
	sec.Summarize()
	if sec.ReasonCodes == nil {
		sec.ReasonCodes = []string{}
	}
	switch r.Status {
	case domain.AgentBlocked:
		if sec.Decision != domain.SecurityDecisionBlock || r.Pending != nil {
			return ErrScan
		}
	case domain.AgentAwaitingConfirmation, domain.AgentAwaitingReview:
		kind := domain.SecurityDecisionRequireConfirmation
		if r.Status == domain.AgentAwaitingReview {
			kind = domain.SecurityDecisionReview
		}

		action := r.Pending
		if sec.Decision != kind || action == nil || action.ActionID == "" || action.ToolName == "" ||
			len(action.State) == 0 || !json.Valid(action.Arguments) {
			return ErrScan
		}

		t.job.Source = source
		t.reply.Pending = &domain.Pending{ToolName: action.ToolName, ActionID: action.ActionID}
		t.pending = t.service.digest(t.job.ID, kind, source, action.ActionID, action.ToolName, action.Arguments)
		if source == domain.SourceLLMOutput && action.ToolName == "send_demo_email" && kind == domain.SecurityDecisionRequireConfirmation {
			var preview approvals.EmailPreview
			if err := json.Unmarshal(action.Arguments, &preview); err != nil {
				return ErrScan
			}
			if preview.To != "" && preview.Subject != "" {
				t.preview = &preview
			}
		}
	default:
		return ErrScan
	}

	t.reply.Security = sec
	if r.Pending != nil {
		if err := t.saveCheckpoint(req, checkpoint{Action: r.Pending, History: ConversationFrom(ctx).Pairs}); err != nil {
			return err
		}
	}
	if source == domain.SourceToolResult {
		return nil // событие уже записано при проверке результата инструмента
	}
	return t.service.DB.Event(ctx, t.actor, source, sec)
}

func (t *turn) complete(ctx context.Context, req domain.AgentRequest, answer string) error {
	text, allowed, err := t.inspect(ctx, domain.SourceLLMOutput, answer, "")
	if err != nil {
		return err
	}
	if t.pending != nil {
		return t.saveCheckpoint(req, checkpoint{Output: answer, Grant: t.pending})
	}
	if allowed {
		t.reply.Message = &domain.Message{ID: t.job.ID, Content: text}
	}
	return nil
}
