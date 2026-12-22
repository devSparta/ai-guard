package chat

import (
	"context"
	"strings"

	"github.com/google/uuid"

	"github.com/your-team/ai-guard/backend/internal/approvals"
	"github.com/your-team/ai-guard/backend/internal/domain"
)

type savedInput struct {
	Input   domain.MessageInput
	Preview *approvals.EmailPreview
}

func (s Service) inputBinding(a domain.Actor, session, job, id string) []byte {
	return s.digest("approval-input-v1", a.Org, a.ID, session, job, id)
}

func (t *turn) saveInput(input domain.MessageInput) error {
	t.job.NextApproval = uuid.NewString()
	aad := t.service.inputBinding(t.actor, t.session, t.job.ID, t.job.NextApproval)
	data, err := t.service.seal(savedInput{input, t.preview}, aad)
	if err != nil {
		return err
	}
	t.job.InputData = data
	return nil
}

func (s Service) loadInput(a domain.Actor, d approvals.Details) (savedInput, error) {
	var saved savedInput
	aad := s.inputBinding(a, d.Session, d.Request, d.ID)
	err := s.open(d.Input, aad, &saved)
	if err != nil || saved.Input.ClientID != d.Client {
		return savedInput{}, domain.ErrConflict
	}
	return saved, nil
}

func (s Service) Preview(ctx context.Context, a domain.Actor, d *approvals.Details) error {
	if d.Actor != a.ID || len(d.Input) == 0 || d.Kind != domain.SecurityDecisionRequireConfirmation {
		return nil
	}
	saved, err := s.loadInput(a, *d)
	if err != nil {
		return err
	}
	if saved.Preview == nil {
		return nil
	}
	policies, err := s.DB.Policies(ctx, a.Org)
	if err != nil {
		return err
	}

	local, _, ok := strings.Cut(saved.Preview.To, "@")
	if !ok {
		return nil
	}
	scan, err := s.Pipeline.Run(ctx, domain.SecurityInput{
		RequestID: a.RequestID, TraceID: a.TraceID, UserID: a.ID, SessionID: d.Session,
		SourceType: domain.SourceLLMOutput, Text: local + " " + saved.Preview.Subject,
		Metadata: map[string]string{"role": a.Roles[0], "preview": "true"},
	}, policies)
	if err != nil || !scan.Valid() {
		return ErrScan
	}
	if scan.Decision == domain.SecurityDecisionAllow {
		d.Preview = saved.Preview
	}
	return nil
}

func (s Service) Resume(ctx context.Context, a domain.Actor, d approvals.Details) (domain.Reply, error) {
	if d.Actor != a.ID {
		return domain.Reply{}, domain.ErrDenied
	}
	if d.Status == "EXPIRED" {
		return domain.Reply{}, domain.ErrExpired
	}
	if !d.CanResume {
		return domain.Reply{}, domain.ErrConflict
	}
	saved, err := s.loadInput(a, d)
	if err != nil {
		return domain.Reply{}, err
	}
	return s.handle(ctx, a, d.Session, saved.Input, d.ID)
}
