package documents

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
		SELECT id, name, created_at
		FROM documents
		WHERE org = $1 AND actor = $2
		ORDER BY created_at DESC, id
	`

	return query.List(ctx, s.Pool, p, q, a.Org, a.ID)
}

func (s Store) Content(ctx context.Context, a domain.Actor, id string) (string, error) {
	var text string
	err := s.Pool.QueryRow(ctx, `
		SELECT content
		FROM documents
		WHERE org = $1 AND actor = $2 AND id = $3
	`, a.Org, a.ID, id).Scan(&text)
	return text, err
}

func (s Store) Create(ctx context.Context, a domain.Actor, id, name, content string) error {
	return audit.WithTx(ctx, s.Pool, a, "document.create", id, func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `
			INSERT INTO documents (org, actor, id, name, content)
			VALUES ($1, $2, $3, $4, $5)
		`, a.Org, a.ID, id, name, content)
		return err
	})
}

func (s Store) Remove(ctx context.Context, a domain.Actor, id string) error {
	return audit.WithTx(ctx, s.Pool, a, "document.delete", id, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `
			DELETE FROM documents
			WHERE org = $1 AND actor = $2 AND id = $3
		`, a.Org, a.ID, id)
		if err == nil && tag.RowsAffected() == 0 {
			return pgx.ErrNoRows
		}

		return err
	})
}
