package audit

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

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
		SELECT id, actor AS user_id, request_id, trace_id, action, target, created_at
		FROM audit_events
		WHERE org = $1
		ORDER BY created_at DESC, id
	`

	return query.List(ctx, s.Pool, p, q, a.Org)
}

type executor interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}

func Record(ctx context.Context, db executor, a domain.Actor, action, target string) error {
	_, err := db.Exec(ctx, `
		INSERT INTO audit_events (org, actor, request_id, trace_id, action, target)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, a.Org, a.ID, a.RequestID, a.TraceID, action, target)
	return err
}

func WithTx(
	ctx context.Context,
	pool *pgxpool.Pool,
	a domain.Actor,
	action, target string,
	f func(pgx.Tx) error,
) error {
	return pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		if err := f(tx); err != nil {
			return err
		}

		return Record(ctx, tx, a, action, target)
	})
}
