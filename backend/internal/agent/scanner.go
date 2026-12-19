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
	// Scan возвращает решение Security Pipeline и, при маскировании, безопасный текст в SafeText.
	// reference — откуда текст (например, "document:<id>"), попадает в метаданные события.
	Scan(ctx context.Context, ac domain.AgentContext, source domain.SecuritySourceType, reference, text string) (domain.Scan, error)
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

func (s PipelineScanner) Scan(ctx context.Context, ac domain.AgentContext, source domain.SecuritySourceType, reference, text string) (domain.Scan, error) {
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
	r, err := s.Pipeline.Run(ctx, domain.SecurityInput{
		RequestID:  ac.RequestID,
		TraceID:    ac.TraceID,
		UserID:     ac.UserID,
		SessionID:  ac.SessionID,
		SourceType: source,
		Text:       text,
		Metadata:   map[string]string{"reference": reference, "run_id": ac.RunID},
	}, policies)
	if err != nil || ctx.Err() != nil {
		return domain.Scan{}, errors.Join(ErrScan, err, ctx.Err())
	}
	if err := validScan(r); err != nil {
		return domain.Scan{}, err
	}
	return r, nil
}

// validScan отклоняет противоречивый результат проверки (те же правила, что в Chat Service).
func validScan(r domain.Scan) error {
	if r.RiskScore < 0 || r.RiskScore > 100 {
		return ErrScan
	}
	switch r.Severity {
	case domain.SeverityLow, domain.SeverityMedium, domain.SeverityHigh, domain.SeverityCritical:
	default:
		return ErrScan
	}
	switch r.Decision {
	case domain.SecurityDecisionAllow, domain.SecurityDecisionAllowWithMasking, domain.SecurityDecisionRequireConfirmation,
		domain.SecurityDecisionReview, domain.SecurityDecisionBlock:
	default:
		return ErrScan
	}
	return nil
}
