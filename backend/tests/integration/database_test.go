//go:build integration

package integration

import (
	"context"
	"errors"
	"os"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/your-team/ai-guard/backend/internal/database"
	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/migrations"
)

func TestOrganizationsAndConcurrentRetry(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("requires disposable TEST_DATABASE_URL")
	}

	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}

	defer pool.Close()

	if err = migrations.Apply(ctx, pool); err != nil {
		t.Fatal(err)
	}

	db := database.New(pool)
	account := func() domain.Actor {
		slug := "qa-" + uuid.NewString()
		pass := uuid.NewString()
		email := "same@example.test"
		if err := db.Bootstrap(ctx, slug, email, pass); err != nil {
			t.Fatal(err)
		}

		a := domain.Actor{RequestID: uuid.NewString(), TraceID: uuid.NewString()}
		login, err := db.Login(ctx, a, slug, email, pass, uuid.NewString(), time.Hour)
		if err != nil {
			t.Fatal(err)
		}

		a.User, err = db.Identity(ctx, login)
		if err != nil {
			t.Fatal(err)
		}

		return a
	}

	one, two := account(), account()
	if one.Org == two.Org || one.ID == two.ID {
		t.Fatal("tenant accounts mixed")
	}

	var doc, session string
	if err := pool.QueryRow(ctx, `
		INSERT INTO documents (org, actor, name, content)
		VALUES ($1, $2, 'test', 'private')
		RETURNING id
	`, one.Org, one.ID).Scan(&doc); err != nil {
		t.Fatal(err)
	}

	if err := pool.QueryRow(ctx, `
		INSERT INTO sessions (org, actor)
		VALUES ($1, $2)
		RETURNING id
	`, one.Org, one.ID).Scan(&session); err != nil {
		t.Fatal(err)
	}

	if _, err := db.Document(ctx, two, doc); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatal(err)
	}

	client := uuid.NewString()
	if _, err := db.Reserve(ctx, two, session, client, []byte{1}); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatal(err)
	}

	var wg sync.WaitGroup
	var winner atomic.Int32

	for range 12 {
		wg.Add(1)
		go func() {
			defer wg.Done()

			_, err := db.Reserve(ctx, one, session, client, []byte{1})
			if err == nil {
				winner.Add(1)
			} else if !errors.Is(err, domain.ErrConflict) {
				t.Error(err)
			}
		}()
	}

	wg.Wait()
	if winner.Load() != 1 {
		t.Fatal("expected one reservation", winner.Load())
	}
}
