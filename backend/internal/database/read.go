package database

import (
	"context"
	"encoding/json"

	"github.com/your-team/ai-guard/backend/internal/database/query"
	"github.com/your-team/ai-guard/backend/internal/domain"
)

func (s Store) Sessions(
	ctx context.Context,
	a domain.Actor,
	p query.Page,
) ([]json.RawMessage, error) {
	q := `
		SELECT id, created_at
		FROM sessions
		WHERE org = $1 AND actor = $2
		ORDER BY created_at DESC, id
	`

	return query.List(ctx, s.Pool, p, q, a.Org, a.ID)
}

func (s Store) History(
	ctx context.Context,
	a domain.Actor,
	p query.Page,
	id string,
) ([]json.RawMessage, error) {
	var own bool
	err := s.Pool.QueryRow(ctx, `
		SELECT true
		FROM sessions
		WHERE org = $1 AND actor = $2 AND id = $3
	`, a.Org, a.ID, id).Scan(&own)
	if err != nil {
		return nil, err
	}

	q := `
		SELECT id, client_id AS client_message_id, prompt, api_reply(result) AS result, created_at
		FROM requests
		WHERE org = $1 AND actor = $2 AND session_id = $3
		  AND result IS NOT NULL
		ORDER BY created_at DESC, id
	`

	return query.List(ctx, s.Pool, p, q, a.Org, a.ID, id)
}
