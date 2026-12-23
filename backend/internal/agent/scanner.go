package agent

import (
	"context"
	"errors"
	"time"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

// ErrScan — Security Pipeline не ответил или ответил некорректно. Текст в модель не передаётся.
var ErrScan = errors.New("agent: security scan failed")

// Scanner проверяет недоверенный текст (результат инструмента) перед передачей в модель.
type Scanner interface {
	Scan(ctx context.Context, ac domain.AgentContext, req ScanRequest) (domain.Scan, error)
}

// ScanRequest — текст на проверку.
type ScanRequest struct {
	Source    domain.SecuritySourceType
	Reference string // откуда текст, например "document:<id>"
	Text      string
	Approved  bool // человек уже одобрил этот текст; BLOCK одобрение не отменяет
}

// PipelineScanner — Scanner поверх domain.Pipeline, того же интерфейса, через который
// Chat Service проверяет запросы и ответы.
type PipelineScanner struct {
	Pipeline domain.Pipeline
	// Policies возвращает политики организации; nil — проверка без политик.
	Policies func(ctx context.Context, org string) ([]domain.Policy, error)
	// Timeout одной проверки; 0 — 5 секунд, как в Chat Service.
	Timeout time.Duration
}

func (s PipelineScanner) Scan(ctx context.Context, ac domain.AgentContext, req ScanRequest) (domain.Scan, error) {
	timeout := s.Timeout
	if timeout <= 0 {
		timeout = 5 * time.Second
	}
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	var policies []domain.Policy
	if s.Policies != nil {
		p, err := s.Policies(ctx, ac.OrganizationID)
		if err != nil {
			return domain.Scan{}, errors.Join(ErrScan, err)
		}
		policies = p
	}
	metadata := map[string]string{"reference": req.Reference, "run_id": ac.RunID}
	if req.Approved {
		metadata["approved"] = "true"
	}
	r, err := s.Pipeline.Run(ctx, domain.SecurityInput{
		RequestID:  ac.RequestID,
		TraceID:    ac.TraceID,
		UserID:     ac.UserID,
		SessionID:  ac.SessionID,
		SourceType: req.Source,
		Text:       req.Text,
		Metadata:   metadata,
	}, policies)
	if err != nil || ctx.Err() != nil {
		return domain.Scan{}, errors.Join(ErrScan, err, ctx.Err())
	}
	if !r.Valid() {
		return domain.Scan{}, ErrScan
	}
	return r, nil
}
