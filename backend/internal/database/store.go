package database

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"

	"github.com/your-team/ai-guard/backend/internal/approvals"
	"github.com/your-team/ai-guard/backend/internal/audit"
	"github.com/your-team/ai-guard/backend/internal/auth"
	"github.com/your-team/ai-guard/backend/internal/documents"
	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/events"
	"github.com/your-team/ai-guard/backend/internal/usage"
	"github.com/your-team/ai-guard/backend/internal/users"
)

type Store struct {
	Pool      *pgxpool.Pool
	Users     users.Store
	Documents documents.Store
	Events    events.Store
	Approvals approvals.Store
	Audit     audit.Store
	Usage     usage.Store
}

func New(pool *pgxpool.Pool) Store {
	return Store{
		Pool:      pool,
		Users:     users.Store{Pool: pool},
		Documents: documents.Store{Pool: pool},
		Events:    events.Store{Pool: pool},
		Approvals: approvals.Store{Pool: pool},
		Audit:     audit.Store{Pool: pool},
		Usage:     usage.Store{Pool: pool},
	}
}

func (s Store) Bootstrap(ctx context.Context, slug, email, password string) error {
	email = auth.Email(email)
	hash, err := auth.Password(email, password, "ADMIN")
	if err != nil {
		return err
	}

	return pgx.BeginFunc(ctx, s.Pool, func(tx pgx.Tx) error {
		var org, id string

		if err := tx.QueryRow(ctx, `
			INSERT INTO organizations (slug)
			VALUES ($1)
			ON CONFLICT DO NOTHING
			RETURNING id
		`, slug).Scan(&org); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return nil
			}

			return err
		}

		if err := tx.QueryRow(ctx, `
			INSERT INTO users (org, email, password_hash, role)
			VALUES ($1, $2, $3, 'ADMIN')
			RETURNING id
		`, org, email, hash).Scan(&id); err != nil {
			return err
		}

		actor := domain.Actor{
			User:      domain.User{Org: org, ID: id},
			RequestID: uuid.NewString(),
			TraceID:   uuid.NewString(),
		}

		return audit.Record(ctx, tx, actor, "organization.create", org)
	})
}

func (s Store) Identity(ctx context.Context, login string) (domain.User, error) {
	var u domain.User
	err := s.Pool.QueryRow(ctx, `
		SELECT u.org, u.id, u.email, ARRAY[u.role], u.active
		FROM logins l
		JOIN users u ON (u.org, u.id) = (l.org, l.actor)
		WHERE l.id = $1 AND l.expires > now() AND u.active
	`, login).Scan(&u.Org, &u.ID, &u.Email, &u.Roles, &u.Active)
	return u, err
}

var dummy, _ = bcrypt.GenerateFromPassword([]byte("no account"), bcrypt.DefaultCost)

func (s Store) Login(
	ctx context.Context,
	a domain.Actor,
	org, email, password, refresh string,
	ttl time.Duration,
) (string, error) {
	var hash string
	err := s.Pool.QueryRow(ctx, `
		SELECT u.org, u.id, u.password_hash
		FROM users u
		JOIN organizations o ON o.id = u.org
		WHERE o.slug = $1 AND u.email = $2 AND u.active
	`, org, auth.Email(email)).Scan(&a.Org, &a.ID, &hash)
	if errors.Is(err, pgx.ErrNoRows) {
		_ = bcrypt.CompareHashAndPassword(dummy, []byte(password))
		return "", domain.ErrDenied
	}
	if err != nil {
		return "", err
	}

	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) != nil {
		if err := audit.Record(ctx, s.Pool, a, "auth.failed", a.ID); err != nil {
			return "", err
		}

		return "", domain.ErrDenied
	}

	var id string

	err = pgx.BeginFunc(ctx, s.Pool, func(tx pgx.Tx) error {
		if err := tx.QueryRow(ctx, `
			INSERT INTO logins (org, actor, token_hash, expires)
			VALUES ($1, $2, $3, $4)
			RETURNING id
		`, a.Org, a.ID, auth.Hash(refresh), time.Now().Add(ttl)).Scan(&id); err != nil {
			return err
		}

		return audit.Record(ctx, tx, a, "auth.login", id)
	})

	return id, err
}

func (s Store) Rotate(ctx context.Context, a domain.Actor, old, next string) (string, error) {
	id := uuid.NewString()

	err := pgx.BeginFunc(ctx, s.Pool, func(tx pgx.Tx) error {
		err := tx.QueryRow(ctx, `
			UPDATE logins l
			SET id = $1, token_hash = $2
			FROM users u
			WHERE (l.org, l.actor) = (u.org, u.id)
			  AND u.active AND l.token_hash = $3 AND l.expires > now()
			RETURNING l.org, l.actor
		`, id, auth.Hash(next), auth.Hash(old)).Scan(&a.Org, &a.ID)
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.ErrDenied
		}
		if err != nil {
			return err
		}

		return audit.Record(ctx, tx, a, "auth.refresh", id)
	})

	return id, err
}

func (s Store) Policies(ctx context.Context, org string) ([]domain.Policy, error) {
	rows, err := s.Pool.Query(ctx, `
		SELECT DISTINCT ON (id) id, version, category, decision, enabled
		FROM policies
		WHERE org = $1
		ORDER BY id, version DESC
	`, org)
	if err != nil {
		return nil, err
	}

	return pgx.CollectRows(rows, pgx.RowToStructByPos[domain.Policy])
}
