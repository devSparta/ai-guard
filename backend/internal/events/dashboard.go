package events

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/your-team/ai-guard/backend/internal/database/query"
)

type Filter struct {
	From, To                             time.Time
	Decision, Severity, Source, Category string
	UserID, RequestID, Search, Sort      string
	MinRisk, MaxRisk                     *int
}

func (f Filter) where(org string) (string, []any) {
	args := []any{org}
	var b strings.Builder
	add := func(condition string, arg any) {
		args = append(args, arg)
		fmt.Fprintf(&b, " AND "+condition, len(args))
	}

	if !f.From.IsZero() {
		add("created_at >= $%d", f.From)
	}
	if !f.To.IsZero() {
		add("created_at < $%d", f.To)
	}
	if f.Decision != "" {
		add("api_security(security)->>'decision' = $%d", f.Decision)
	}
	if f.Severity != "" {
		add("security->>'severity' = $%d", f.Severity)
	}
	if f.Source != "" {
		add("source = $%d", f.Source)
	}
	if f.Category != "" {
		add("event_categories(security) ? $%d", f.Category)
	}
	if f.UserID != "" {
		add("actor = $%d", f.UserID)
	}
	if f.RequestID != "" {
		add("request_id = $%d", f.RequestID)
	}
	if f.MinRisk != nil {
		add("(security->>'risk_score')::int >= $%d", *f.MinRisk)
	}
	if f.MaxRisk != nil {
		add("(security->>'risk_score')::int <= $%d", *f.MaxRisk)
	}
	if f.Search != "" {
		add(`strpos(lower(concat_ws(' ', id, request_id, trace_id, actor, source,
            security->>'reason_codes', security->>'decision')), lower($%d::text)) > 0`, f.Search)
	}
	return b.String(), args
}

func (s Store) List(ctx context.Context, org string, page query.Page, f Filter) (json.RawMessage, error) {
	order := "created_at DESC, id DESC"
	switch f.Sort {
	case "oldest":
		order = "created_at, id"
	case "risk-desc":
		order = "(security->>'risk_score')::int DESC, " + order
	case "risk-asc":
		order = "(security->>'risk_score')::int, " + order
	}
	conditions, args := f.where(org)
	statement := fmt.Sprintf(`
        SELECT jsonb_build_object(
            'total', (SELECT count(*) FROM security_events WHERE org=$1 %s),
            'items', COALESCE(jsonb_agg(t), '[]'::jsonb)
        )
        FROM (%s %s ORDER BY %s LIMIT %d OFFSET %d) t
    `, conditions, eventFields, conditions, order, page.Limit, page.Offset)

	var result json.RawMessage
	err := s.Pool.QueryRow(ctx, statement, args...).Scan(&result)
	return result, err
}

type Metrics struct {
	From, To      time.Time
	Scope, Bucket string
}

const totals = `
    SELECT jsonb_build_object(
        'total',count(*),
        'allowed',count(*) FILTER(WHERE security->>'decision'='ALLOW'),
        'blocked',count(*) FILTER(WHERE security->>'decision'='BLOCK'),
        'review',count(*) FILTER(WHERE security->>'decision'='REVIEW'),
        'confirmation',count(*) FILTER(WHERE security->>'decision'='REQUIRE_CONFIRMATION')
    ) FROM data`

const activity = `
    , periods AS (
        SELECT generate_series(
            date_trunc($4::text,$2::timestamptz AT TIME ZONE 'UTC'),
            ($3::timestamptz - interval '1 microsecond') AT TIME ZONE 'UTC',
            CASE WHEN $4='hour' THEN interval '1 hour' ELSE interval '1 day' END
        ) AS bucket
    ), counts AS (
        SELECT date_trunc($4,created_at AT TIME ZONE 'UTC') AS bucket,
            count(*) AS total,
            count(*) FILTER(WHERE security->>'decision'='BLOCK') AS blocked
        FROM data GROUP BY 1
    )
    SELECT jsonb_build_object('items',jsonb_agg(jsonb_build_object(
        'bucket',bucket AT TIME ZONE 'UTC',
        'total',COALESCE(total,0),'blocked',COALESCE(blocked,0)
    ) ORDER BY bucket)) FROM periods LEFT JOIN counts USING(bucket)`

func distribution(key string) string {
	values := "SELECT security->>'" + key + "' AS label FROM data"
	if key == "category" {
		values = "SELECT jsonb_array_elements_text(event_categories(security)) AS label FROM data"
	}
	return `
        SELECT jsonb_build_object('items',COALESCE(jsonb_agg(jsonb_build_object(
            '` + key + `',label,'value',n
        ) ORDER BY n DESC,label),'[]'::jsonb))
        FROM (SELECT label,count(*) AS n FROM (` + values + `) labels GROUP BY label) groups_by_label`
}

func (s Store) Stats(ctx context.Context, org, chart string, m Metrics) (json.RawMessage, error) {
	source := "SELECT created_at, api_security(security) AS security FROM security_events WHERE org=$1"
	if m.Scope == "requests" {
		source = `SELECT created_at, api_security(result->'security') AS security
            FROM requests WHERE org=$1 AND result IS NOT NULL`
	}
	query := "WITH data AS (" + source + `
        AND ($2::timestamptz IS NULL OR created_at >= $2)
        AND ($3::timestamptz IS NULL OR created_at < $3)
    ) `
	args := []any{org, nil, nil}
	if !m.From.IsZero() {
		args[1] = m.From
	}
	if !m.To.IsZero() {
		args[2] = m.To
	}

	switch chart {
	case "activity":
		query += activity
		args = append(args, m.Bucket)
	case "severity":
		query += distribution("severity")
	case "decisions":
		query += distribution("decision")
	case "categories":
		query += distribution("category")
	default:
		query += totals
	}

	var result json.RawMessage
	err := s.Pool.QueryRow(ctx, query, args...).Scan(&result)
	return result, err
}
