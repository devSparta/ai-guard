package chat

import (
	"context"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"slices"
	"time"

	"github.com/your-team/ai-guard/backend/internal/approvals"
	"github.com/your-team/ai-guard/backend/internal/database"
	"github.com/your-team/ai-guard/backend/internal/domain"
)

type Repository interface {
	Conversation(context.Context, domain.Actor, string, []byte) ([]domain.Exchange, error)
	Reserve(context.Context, domain.Actor, string, string, []byte) (database.Job, error)
	Finish(context.Context, domain.Actor, database.Job, *domain.Reply, string, []byte, bool) error
	ClaimApproval(context.Context, domain.Actor, database.Job) error
	Release(context.Context, domain.Actor, database.Job)
	Event(context.Context, domain.Actor, domain.SecuritySourceType, domain.SecurityResult) error
	Policies(context.Context, string) ([]domain.Policy, error)
	Document(context.Context, domain.Actor, string) (string, error)
}

type Service struct {
	DB           Repository
	Pipeline     domain.Pipeline
	Agent        domain.AgentRuntime
	Checkpoints  cipher.AEAD
	StoreContent bool
	Key          []byte
}

var ErrScan = errors.New("scan failed")

func (s Service) digest(v ...any) []byte {
	mac := hmac.New(sha256.New, s.Key)
	_ = json.NewEncoder(mac).Encode(v)
	return mac.Sum(nil)
}

func (s Service) check(
	ctx context.Context,
	a domain.Actor,
	in domain.SecurityInput,
	policies []domain.Policy,
) (domain.Scan, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	r, err := s.Pipeline.Run(ctx, in, policies)
	if err != nil || ctx.Err() != nil || !r.Valid() {
		return domain.Scan{}, ErrScan
	}

	if r.ReasonCodes == nil {
		r.ReasonCodes = []string{}
	}

	r.Summarize()

	return r, s.DB.Event(ctx, a, in.SourceType, r.SecurityResult)
}

func (s Service) Simulate(
	ctx context.Context,
	a domain.Actor,
	text string,
	src domain.SecuritySourceType,
) (domain.SecurityResult, error) {
	policies, err := s.DB.Policies(ctx, a.Org)
	if err != nil {
		return domain.SecurityResult{}, err
	}

	input := domain.SecurityInput{
		RequestID:  a.RequestID,
		TraceID:    a.TraceID,
		UserID:     a.ID,
		SourceType: src,
		Text:       text,
		Metadata:   map[string]string{"simulation": "true"},
	}

	scan, err := s.check(ctx, a, input, policies)
	return scan.SecurityResult, err
}

type turn struct {
	service  Service
	actor    domain.Actor
	session  string
	job      database.Job
	policies []domain.Policy

	prompt      string
	pending     []byte
	outputGrant []byte
	reply       domain.Reply
	preview     *approvals.EmailPreview
}

func (s Service) HandleMessage(
	ctx context.Context,
	actor domain.Actor,
	session string,
	input domain.MessageInput,
) (domain.Reply, error) {
	return s.handle(ctx, actor, session, input, "")
}

func (s Service) handle(
	ctx context.Context, actor domain.Actor, session string, input domain.MessageInput, expected string,
) (domain.Reply, error) {
	digest := s.digest(actor.Org, actor.ID, session, input)
	job, err := s.DB.Reserve(ctx, actor, session, input.ClientID, digest)
	if err != nil {
		return domain.Reply{}, err
	}

	if job.Cached != nil {
		if expected != "" {
			return domain.Reply{}, domain.ErrConflict
		}
		return *job.Cached, nil
	}

	committed := false
	defer func() {
		if !committed {
			s.DB.Release(ctx, actor, job)
		}
	}()

	if expected != "" && job.ApprovalID != expected {
		return domain.Reply{}, domain.ErrConflict
	}

	policies, err := s.DB.Policies(ctx, actor.Org)
	if err != nil {
		return domain.Reply{}, err
	}

	request := turn{
		service:  s,
		actor:    actor,
		session:  session,
		job:      job,
		policies: policies,
	}

	request.reply.Security = domain.SecurityResult{
		Severity:    domain.SeverityLow,
		Decision:    domain.SecurityDecisionAllow,
		ReasonCodes: []string{},
	}

	if err := request.process(ctx, input); err != nil {
		return domain.Reply{}, err
	}

	if request.pending != nil {
		if err := request.saveInput(input); err != nil {
			return domain.Reply{}, err
		}
	}

	err = s.DB.Finish(ctx, actor, request.job, &request.reply, request.prompt, request.pending, s.StoreContent)
	committed = err == nil
	return request.reply, err
}

func (t *turn) inspect(
	ctx context.Context,
	source domain.SecuritySourceType,
	text, reference string,
) (string, bool, error) {
	input := domain.SecurityInput{
		RequestID:  t.actor.RequestID,
		TraceID:    t.actor.TraceID,
		UserID:     t.actor.ID,
		SessionID:  t.session,
		SourceType: source,
		Text:       text,
		Metadata: map[string]string{
			"role":      t.actor.Roles[0],
			"reference": reference,
		},
	}

	scan, err := t.service.check(ctx, t.actor, input, t.policies)
	if err != nil {
		return "", false, err
	}

	switch scan.Decision {
	case domain.SecurityDecisionRequireConfirmation,
		domain.SecurityDecisionReview:

		fingerprint := t.service.digest(
			t.job.ID, source, reference, text, t.actor.Roles, t.policies, scan.SecurityResult,
		)
		approved := slices.ContainsFunc(t.job.Grants, func(grant []byte) bool {
			return hmac.Equal(grant, fingerprint)
		})

		if source == domain.SourceLLMOutput && hmac.Equal(t.outputGrant, fingerprint) {
			approved = true
		}

		if !approved {
			if len(t.job.ResumeData) > 0 {
				return "", false, domain.ErrConflict
			}
			t.job.Source = source
			t.pending = fingerprint
			t.reply.Security = scan.SecurityResult
			return "", false, nil
		}

		input.Metadata["approved"] = "true"
		scan, err = t.service.check(ctx, t.actor, input, t.policies)
		if err != nil {
			return "", false, err
		}
	}

	switch scan.Decision {
	case domain.SecurityDecisionBlock:
		t.reply.Security = scan.SecurityResult
		return "", false, nil
	case domain.SecurityDecisionAllow:
	default:
		return "", false, ErrScan
	}

	summary := &t.reply.Security
	if scan.RiskScore > summary.RiskScore {
		summary.RiskScore = scan.RiskScore
		summary.Severity = scan.Severity
	}

	summary.ReasonCodes = append(summary.ReasonCodes, scan.ReasonCodes...)

	return text, true, nil
}
