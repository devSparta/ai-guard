package query

import (
	"context"
	"encoding/json"
	"strconv"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Page struct {
	Limit  int
	Offset int
}

func List(
	ctx context.Context,
	pool *pgxpool.Pool,
	p Page,
	q string,
	args ...any,
) ([]json.RawMessage, error) {
	page := " LIMIT " + strconv.Itoa(p.Limit) + " OFFSET " + strconv.Itoa(p.Offset)
	query := "SELECT to_jsonb(t) FROM (" + q + page + ") t"
	rows, err := pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}

	items, err := pgx.CollectRows(rows, pgx.RowTo[json.RawMessage])
	if items == nil {
		items = []json.RawMessage{}
	}

	return items, err
}
