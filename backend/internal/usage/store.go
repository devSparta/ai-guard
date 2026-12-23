// Package usage хранит расход токенов: одна запись на одно обращение к модели.
package usage

import (
	"context"
	"encoding/json"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Store struct{ Pool *pgxpool.Pool }

// Record — расход одного обращения к модели.
type Record struct {
	Org, Actor       string
	Request          string // requests.id — сообщение чата
	Provider, Model  string
	PromptTokens     int
	CompletionTokens int
	// TotalTokens — итог по данным провайдера. Может быть больше суммы входа и выхода:
	// некоторые модели отдельно учитывают токены рассуждений.
	TotalTokens int
}

func (s Store) Add(ctx context.Context, r Record) error {
	r.PromptTokens, r.CompletionTokens = max(r.PromptTokens, 0), max(r.CompletionTokens, 0)
	r.TotalTokens = max(r.TotalTokens, r.PromptTokens+r.CompletionTokens)
	_, err := s.Pool.Exec(ctx, `
		INSERT INTO llm_usage (org, actor, request_id, provider, model,
		                       prompt_tokens, completion_tokens, total_tokens)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
	`, r.Org, r.Actor, r.Request, r.Provider, r.Model, r.PromptTokens, r.CompletionTokens, r.TotalTokens)
	return err
}

// Filter — выборка для отчёта. Пустые поля не ограничивают результат.
type Filter struct {
	Actor, Request string
	From, To       time.Time
	GroupBy        string // day, model или user
}

const counters = `
	'requests', count(DISTINCT request_id), 'calls', count(*),
	'prompt_tokens', COALESCE(sum(prompt_tokens), 0),
	'completion_tokens', COALESCE(sum(completion_tokens), 0),
	'total_tokens', COALESCE(sum(total_tokens), 0)`

// Report возвращает общий расход и расход по группам: дни по порядку, модели и пользователи по убыванию.
func (s Store) Report(ctx context.Context, org string, f Filter) (json.RawMessage, error) {
	key, order := `to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD')`, "key"
	switch f.GroupBy {
	case "model":
		key, order = "model", "tokens DESC, key"
	case "user":
		key, order = "actor::text", "tokens DESC, key"
	}

	var result json.RawMessage
	err := s.Pool.QueryRow(ctx, `
		WITH data AS (
		    SELECT * FROM llm_usage
		    WHERE org = $1
		      AND ($2::uuid IS NULL OR actor = $2)
		      AND ($3::uuid IS NULL OR request_id = $3)
		      AND ($4::timestamptz IS NULL OR created_at >= $4)
		      AND ($5::timestamptz IS NULL OR created_at < $5)
		), grouped AS (
		    SELECT `+key+` AS key, sum(total_tokens) AS tokens,
		           jsonb_build_object('key', `+key+`, `+counters+`) AS item
		    FROM data GROUP BY 1
		)
		SELECT jsonb_build_object(
		    'total', (SELECT jsonb_build_object(`+counters+`) FROM data),
		    'items', (SELECT COALESCE(jsonb_agg(item ORDER BY `+order+`), '[]'::jsonb) FROM grouped)
		)
	`, org, optional(f.Actor), optional(f.Request), date(f.From), date(f.To)).Scan(&result)
	return result, err
}

func optional(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func date(t time.Time) *time.Time {
	if t.IsZero() {
		return nil
	}
	return &t
}
