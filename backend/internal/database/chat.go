package database

import (
	"bytes"
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/your-team/ai-guard/backend/internal/audit"
	"github.com/your-team/ai-guard/backend/internal/domain"
)

type Job struct {
	ID, Lease string
	Cached    *domain.Reply
	Grants    [][]byte
}

func (s Store) Reserve(
	ctx context.Context,
	a domain.Actor,
	session, client string,
	digest []byte,
) (Job, error) {
	j := Job{Lease: uuid.NewString()}

	err := pgx.BeginFunc(ctx, s.Pool, func(tx pgx.Tx) error {
		var oldDigest []byte
		var busy bool

		err := tx.QueryRow(ctx, `
			INSERT INTO requests (org, actor, session_id, client_id, digest)
			SELECT org, actor, id, $4, $5
			FROM sessions
			WHERE org = $1 AND actor = $2 AND id = $3
			ON CONFLICT (org, actor, session_id, client_id) DO UPDATE SET client_id = excluded.client_id
			RETURNING id, digest, COALESCE(until_at > now(), false), result
		`, a.Org, a.ID, session, client, digest).Scan(&j.ID, &oldDigest, &busy, &j.Cached)
		if err != nil {
			return err
		}

		if busy || !bytes.Equal(oldDigest, digest) {
			return domain.ErrConflict
		}

		if j.Cached != nil && j.Cached.Pending != nil {
			if err := j.resume(ctx, tx, a); err != nil {
				return err
			}
		}

		if j.Cached != nil {
			return nil
		}

		_, err = tx.Exec(ctx, `
			UPDATE requests
			SET lease = $2, until_at = now() + interval '3 minutes'
			WHERE id = $1 AND org = $3 AND actor = $4
		`, j.ID, j.Lease, a.Org, a.ID)
		return err
	})

	return j, err
}

func (j *Job) resume(ctx context.Context, tx pgx.Tx, a domain.Actor) error {
	var status string
	var expired bool

	err := tx.QueryRow(ctx, `
		SELECT status, expires <= now()
		FROM approvals
		WHERE org = $1 AND actor = $2 AND request_id = $3
		  AND id = $4
		FOR UPDATE
	`, a.Org, a.ID, j.ID, j.Cached.Pending.ID).Scan(&status, &expired)
	if err != nil {
		return err
	}

	if expired {
		return domain.ErrExpired
	}

	switch status {
	case "PENDING":
		return nil

	case "APPROVED":
		j.Cached = nil

		if err := tx.QueryRow(ctx, `
			SELECT array_agg(fingerprint)
			FROM approvals
			WHERE org = $1 AND actor = $2 AND request_id = $3
			  AND status = 'APPROVED'
			  AND expires > now()
		`, a.Org, a.ID, j.ID).Scan(&j.Grants); err != nil {
			return err
		}

	default:
		j.Cached.Pending = nil
		j.Cached.Security.Decision = domain.SecurityDecisionBlock
		return nil
	}

	return nil
}

func (s Store) Release(ctx context.Context, a domain.Actor, j Job) {
	c, cancel := context.WithTimeout(context.WithoutCancel(ctx), 3*time.Second)
	defer cancel()

	_, _ = s.Pool.Exec(c, `
		UPDATE requests
		SET lease = null, until_at = null
		WHERE org = $1 AND actor = $2 AND id = $3 AND lease = $4
	`, a.Org, a.ID, j.ID, j.Lease)
}

func (s Store) Finish(
	ctx context.Context,
	a domain.Actor,
	j Job,
	r *domain.Reply,
	prompt string,
	fingerprint []byte,
	store bool,
) error {
	return audit.WithTx(ctx, s.Pool, a, "chat."+string(r.Security.Decision), j.ID, func(tx pgx.Tx) error {
		if len(j.Grants) > 0 && fingerprint == nil {
			tag, err := tx.Exec(ctx, `
				UPDATE approvals
				SET status = 'USED'
				WHERE org = $1 AND actor = $2 AND request_id = $3
				  AND status = 'APPROVED'
				  AND expires > now()
			`, a.Org, a.ID, j.ID)
			if err != nil {
				return err
			}

			if tag.RowsAffected() != int64(len(j.Grants)) {
				return domain.ErrExpired
			}
		}

		if fingerprint != nil {
			pending := domain.Pending{Kind: r.Security.Decision}

			err := tx.QueryRow(ctx, `
				INSERT INTO approvals (org, actor, request_id, kind, fingerprint, reason_codes)
				VALUES ($1, $2, $3, $4, $5, $6)
				RETURNING id, expires
			`, a.Org, a.ID, j.ID, pending.Kind, fingerprint, r.Security.ReasonCodes).Scan(
				&pending.ID, &pending.Expires,
			)
			if err != nil {
				return err
			}

			pending.Expires = pending.Expires.UTC()
			r.Pending = &pending
		}

		saved := *r
		if !store || r.Message == nil {
			prompt = ""
			saved.Message = nil
		}

		tag, err := tx.Exec(ctx, `
			UPDATE requests
			SET lease = null, until_at = null,
			    result = $5, prompt = NULLIF($6, '')
			WHERE org = $1 AND actor = $2 AND id = $3 AND lease = $4
		`, a.Org, a.ID, j.ID, j.Lease, saved, prompt)
		if err != nil {
			return err
		}

		if tag.RowsAffected() != 1 {
			return domain.ErrConflict
		}

		return nil
	})
}

func (s Store) Document(ctx context.Context, a domain.Actor, id string) (string, error) {
	return s.Documents.Content(ctx, a, id)
}

func (s Store) Event(
	ctx context.Context,
	a domain.Actor,
	source domain.SecuritySourceType,
	r domain.SecurityResult,
) error {
	return s.Events.Record(ctx, a, source, r)
}
