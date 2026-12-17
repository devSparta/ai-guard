package database

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/your-team/ai-guard/backend/internal/audit"
	"github.com/your-team/ai-guard/backend/internal/domain"
)

func (s Store) Logout(ctx context.Context, a domain.Actor) error {
	return audit.WithTx(ctx, s.Pool, a, "auth.logout", a.LoginID, func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `
			DELETE FROM logins
			WHERE org = $1 AND actor = $2 AND id = $3
		`, a.Org, a.ID, a.LoginID)
		return err
	})
}

func (s Store) CreateSession(ctx context.Context, a domain.Actor, id string) error {
	return audit.WithTx(ctx, s.Pool, a, "session.create", id, func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `
			INSERT INTO sessions (org, actor, id)
			VALUES ($1, $2, $3)
		`, a.Org, a.ID, id)
		return err
	})
}

func (s Store) SavePolicy(ctx context.Context, a domain.Actor, p domain.Policy) error {
	return audit.WithTx(ctx, s.Pool, a, "policy.version", p.ID, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `
			INSERT INTO policies (org, id, version, category, decision, enabled, actor)
			SELECT $1, $2, $3::int + 1, $4, $5, $6, $7
			WHERE (
			    SELECT COALESCE(max(version), 0)
			    FROM policies
			    WHERE org = $1 AND id = $2
			) = $3
		`, a.Org, p.ID, p.Version, p.Category, p.Decision, p.Enabled, a.ID)
		if err == nil && tag.RowsAffected() == 0 {
			return domain.ErrConflict
		}

		return err
	})
}
