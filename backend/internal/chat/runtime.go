package chat

import (
	"context"
	"encoding/json"
	"strings"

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
	if len(t.job.ResumeData) > 0 {
		state, err := t.restore(req)
		if err != nil {
			return err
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
		response, err = t.service.Agent.Run(ctx, req)
		if err != nil {
			return err
		}
	}

	return t.handleResponse(ctx, req, response)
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

	sec := *r.Security
	sec.Detections = nil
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

		t.reply.Pending = &domain.Pending{ToolName: action.ToolName, ActionID: action.ActionID}
		t.pending = t.service.digest(t.job.ID, kind, action.ActionID, action.ToolName, action.Arguments)
	default:
		return ErrScan
	}

	t.reply.Security = sec
	if r.Pending != nil {
		if err := t.saveCheckpoint(req, checkpoint{Action: r.Pending}); err != nil {
			return err
		}
	}
	return t.service.DB.Event(ctx, t.actor, domain.SourceLLMOutput, sec)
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
