package app

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/your-team/ai-guard/backend/internal/chat"
	"github.com/your-team/ai-guard/backend/internal/config"
	"github.com/your-team/ai-guard/backend/internal/database"
	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/httpapi"
	"github.com/your-team/ai-guard/backend/internal/llm"
	"github.com/your-team/ai-guard/backend/internal/optimizer"
	"github.com/your-team/ai-guard/backend/migrations"
)

func Build(ctx context.Context, c config.Config) (*http.Server, func(), error) {
	return BuildWithPipeline(ctx, c, func(limits *optimizer.Limits) (domain.Pipeline, error) {
		if c.Fixture {
			return Fixture{}, nil
		}
		return newSecurityPipeline(limits, c.Problem.W), nil
	})
}

func BuildWithPipeline(
	ctx context.Context,
	c config.Config,
	connect func(*optimizer.Limits) (domain.Pipeline, error),
) (*http.Server, func(), error) {
	model, err := llm.NewFromEnv()
	if err != nil {
		return nil, nil, err
	}

	plan, err := c.Problem.Greedy()
	if err != nil {
		return nil, nil, err
	}

	limits, err := optimizer.NewLimits(plan.Workers)
	if err != nil {
		return nil, nil, err
	}

	engine, err := connect(limits)
	if err != nil {
		return nil, nil, err
	}
	if engine == nil {
		return nil, nil, fmt.Errorf("missing security pipeline")
	}

	pg, err := pgxpool.ParseConfig(c.DSN)
	if err != nil {
		return nil, nil, err
	}

	pg.ConnConfig.RuntimeParams["timezone"] = "UTC"
	pool, err := pgxpool.NewWithConfig(ctx, pg)
	if err != nil {
		return nil, nil, err
	}

	store := database.New(pool)
	err = migrations.Apply(ctx, pool)
	if err == nil && (c.Email != "" || c.Password != "") {
		err = store.Bootstrap(ctx, c.Org, c.Email, c.Password)
	}
	if err != nil {
		pool.Close()
		return nil, nil, err
	}

	runtime, err := newRuntime(model, store, engine, c.AgentStateKey, c.Fixture)
	if err != nil {
		pool.Close()
		return nil, nil, err
	}

	checkpoints, err := chat.NewCheckpointCipher(c.AgentStateKey)
	if err != nil {
		pool.Close()
		return nil, nil, err
	}

	chatService := chat.Service{
		DB:           store,
		Pipeline:     engine,
		Agent:        runtime,
		Checkpoints:  checkpoints,
		StoreContent: c.Store,
		Key:          c.Tokens.Key,
	}

	api := httpapi.Server{
		Fixture: c.Fixture,
		DB:      store,
		Chat:    chatService,
		Tokens:  c.Tokens,
		Origin:  c.Origin,
	}

	server := &http.Server{
		Addr:              c.Address,
		Handler:           api.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      100 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    32768,
	}

	log.Printf("fixture=%t, detector limits=%v, provider=%s", c.Fixture, plan.Workers, model.Name())

	cleanup, cancel := context.WithCancel(context.Background())
	go func() {
		ticker := time.NewTicker(time.Minute)
		defer ticker.Stop()
		for {
			if err := store.Approvals.PurgeExpired(cleanup); err != nil && cleanup.Err() == nil {
				log.Print("approval cleanup failed")
			}
			select {
			case <-cleanup.Done():
				return
			case <-ticker.C:
			}
		}
	}()
	closePool := func() {
		cancel()
		pool.Close()
	}
	return server, closePool, nil
}
