package migrations

import (
	"context"
	"embed"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed *.sql
var files embed.FS

func Apply(ctx context.Context, p *pgxpool.Pool) error {
	return pgx.BeginFunc(ctx, p, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(27031109)"); err != nil {
			return err
		}

		const createVersions = `
			CREATE TABLE IF NOT EXISTS schema_versions (
			    name text PRIMARY KEY,
			    applied_at timestamptz DEFAULT now()
			)
		`
		if _, err := tx.Exec(ctx, createVersions); err != nil {
			return err
		}

		entries, err := files.ReadDir(".")
		if err != nil {
			return err
		}

		const reserveVersion = `
			INSERT INTO schema_versions (name)
			VALUES ($1)
			ON CONFLICT DO NOTHING
		`

		for _, f := range entries {
			tag, err := tx.Exec(ctx, reserveVersion, f.Name())
			if err != nil {
				return err
			}

			if tag.RowsAffected() == 0 {
				continue
			}

			sql, err := files.ReadFile(f.Name())
			if err != nil {
				return err
			}

			if _, err = tx.Exec(ctx, string(sql)); err != nil {
				return fmt.Errorf("%s: %w", f.Name(), err)
			}
		}

		return nil
	})
}
