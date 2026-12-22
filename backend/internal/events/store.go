package events

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/your-team/ai-guard/backend/internal/audit"
	"github.com/your-team/ai-guard/backend/internal/database/query"
	"github.com/your-team/ai-guard/backend/internal/domain"
)

type Store struct{ Pool *pgxpool.Pool }

const eventFields = `
	SELECT id, actor AS user_id, request_id, trace_id,
	       source AS source_type, api_security(security) AS security, created_at
	FROM security_events
	WHERE org = $1
`

func (s Store) List(
	ctx context.Context,
	a domain.Actor,
	p query.Page,
	decision string,
) ([]json.RawMessage, error) {
	args := []any{a.Org}
	q := eventFields
	if decision != "" {
		q += ` AND api_security(security) ->> 'decision' = $2`
		args = append(args, decision)
	}

	q += ` ORDER BY created_at DESC, id`

	return query.List(ctx, s.Pool, p, q, args...)
}

func (s Store) ByID(ctx context.Context, a domain.Actor, id string) (json.RawMessage, error) {
	var item json.RawMessage
	const query = "SELECT to_jsonb(t) FROM (" + eventFields + " AND id = $2) t"
	err := s.Pool.QueryRow(ctx, query, a.Org, id).Scan(&item)
	return item, err
}

func (s Store) Stats(ctx context.Context, a domain.Actor) (json.RawMessage, error) {
	var stats json.RawMessage
	err := s.Pool.QueryRow(ctx, `
		SELECT jsonb_build_object(
		    'total', count(*),
		    'allowed', count(*) FILTER (WHERE api_security(security) ->> 'decision' = 'ALLOW'),
		    'blocked', count(*) FILTER (WHERE security ->> 'decision' = 'BLOCK'),
		    'review', count(*) FILTER (WHERE security ->> 'decision' = 'REVIEW'),
		    'confirmation', count(*) FILTER (WHERE security ->> 'decision' = 'REQUIRE_CONFIRMATION')
		)
		FROM security_events
		WHERE org = $1
	`, a.Org).Scan(&stats)
	return stats, err
}

func (s Store) Record(
	ctx context.Context,
	a domain.Actor,
	source domain.SecuritySourceType,
	r domain.SecurityResult,
) error {
	r.Detections = nil
	action := "scan." + string(source) + "." + string(r.Decision)
	return audit.WithTx(ctx, s.Pool, a, action, a.RequestID, func(tx pgx.Tx) error {
		if r.Decision == domain.SecurityDecisionAllow && len(r.ReasonCodes) == 0 {
			return nil
		}

		_, err := tx.Exec(ctx, `
			INSERT INTO security_events (org, actor, request_id, trace_id, source, security)
			VALUES ($1, $2, $3, $4, $5, $6)
		`, a.Org, a.ID, a.RequestID, a.TraceID, source, r)
		return err
	})
}
