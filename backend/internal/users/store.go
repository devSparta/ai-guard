package users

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
		SELECT id, email, ARRAY[role] AS roles, active
		FROM users
		WHERE org = $1
		ORDER BY email
	`

	return query.List(ctx, s.Pool, p, q, a.Org)
}

func (s Store) Create(ctx context.Context, a domain.Actor, id, email, hash, role string) error {
	return audit.WithTx(ctx, s.Pool, a, "user.create", id, func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `
			INSERT INTO users (org, id, email, password_hash, role)
			VALUES ($1, $2, $3, $4, $5)
		`, a.Org, id, email, hash, role)
		return err
	})
}

func (s Store) Update(
	ctx context.Context,
	a domain.Actor,
	id, role string,
	active bool,
) (domain.User, error) {
	var u domain.User
	err := audit.WithTx(ctx, s.Pool, a, "user.update", id, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtext($1))`, a.Org); err != nil {
			return err
		}

		var valid bool

		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (
			    SELECT 1
			    FROM users
			    WHERE org = $1 AND id = $2 AND active AND role = 'ADMIN' AND id <> $3
			)
		`, a.Org, a.ID, id).Scan(&valid); err != nil {
			return err
		}

		if !valid {
			return domain.ErrDenied
		}

		if err := tx.QueryRow(ctx, `
			UPDATE users
			SET role = $3, active = $4
			WHERE org = $1 AND id = $2
			RETURNING id, email, ARRAY[role], active
		`, a.Org, id, role, active).Scan(&u.ID, &u.Email, &u.Roles, &u.Active); err != nil {
			return err
		}

		_, err := tx.Exec(ctx, `
			DELETE FROM logins
			WHERE org = $1 AND actor = $2
		`, a.Org, id)
		return err
	})

	return u, err
}
