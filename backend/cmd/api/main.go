package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/your-team/ai-guard/backend/internal/app"
	"github.com/your-team/ai-guard/backend/internal/config"
)

func main() {
	c, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	startup, cancel := context.WithTimeout(ctx, 30*time.Second)
	server, closeDB, err := app.Build(startup, c)
	cancel()
	if err != nil {
		log.Fatalf(
			"startup failed (%T), check fixture mode, LLM provider, PostgreSQL and bootstrap settings",
			err,
		)
	}

	defer closeDB()

	done := make(chan error, 1)
	go func() { done <- server.ListenAndServe() }()
	select {
	case <-ctx.Done():
		deadline, cancel := context.WithTimeout(context.Background(), 95*time.Second)
		defer cancel()

		if err := server.Shutdown(deadline); err != nil {
			log.Print(err)
		}

	case err := <-done:
		if !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}
}
