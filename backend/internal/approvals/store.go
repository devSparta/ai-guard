package approvals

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

func (s Store) List(
	ctx context.Context,
	a domain.Actor,
	p query.Page,
) ([]json.RawMessage, error) {
	q := `
		SELECT id, actor AS user_id, request_id, kind, reason_codes, tool_name, action_id,
		       status, expires AS expires_at, risk_score, severity, source_type
		FROM approvals
		WHERE org = $1
		  AND (actor = $2 OR ($3 AND kind = 'REVIEW'))
		  AND expires > now()
		  AND status = 'PENDING'
		ORDER BY expires, id
	`

	return query.List(ctx, s.Pool, p, q, a.Org, a.ID, a.Analyst())
}

func (s Store) Decide(ctx context.Context, a domain.Actor, id, status string) error {
	return audit.WithTx(ctx, s.Pool, a, "approval."+status, id, func(tx pgx.Tx) error {
		var expired bool
		var state string

		err := tx.QueryRow(ctx, `
			SELECT expires <= now(), status
			FROM approvals
			WHERE org = $1 AND id = $2
			  AND (
			      (kind = 'REQUIRE_CONFIRMATION' AND actor = $3)
			      OR (kind = 'REVIEW' AND $4 AND actor <> $3)
			  )
			FOR UPDATE
		`, a.Org, id, a.ID, a.Analyst()).Scan(&expired, &state)
		if err != nil {
			return err
		}

		if expired {
			return domain.ErrExpired
		}

		if state != "PENDING" {
			return domain.ErrConflict
		}

		_, err = tx.Exec(ctx, `
			UPDATE approvals
			SET status = $3,
			    input_data = CASE WHEN $3 = 'REJECTED' THEN NULL ELSE input_data END,
			    resume_data = CASE WHEN $3 = 'REJECTED' THEN NULL ELSE resume_data END
			WHERE org = $1 AND id = $2
		`, a.Org, id, status)
		if err != nil || status != "REJECTED" {
			return err
		}

		_, err = tx.Exec(ctx, `
			UPDATE requests r
			SET result = jsonb_set(
			    r.result || '{"pending_approval":null}'::jsonb,
			    '{security,decision}', '"BLOCK"'::jsonb
			)
			FROM approvals ap
			WHERE ap.org = $1 AND ap.id = $2
			  AND (r.org, r.actor, r.id) = (ap.org, ap.actor, ap.request_id)
			  AND r.result #>> '{pending_approval,id}' = ap.id::text
		`, a.Org, id)
		return err
	})
}
