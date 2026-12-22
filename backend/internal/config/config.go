package config

import (
	"fmt"
	"net"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/your-team/ai-guard/backend/internal/agent"
	"github.com/your-team/ai-guard/backend/internal/auth"
	"github.com/your-team/ai-guard/backend/internal/optimizer"
)

type Config struct {
	Address string
	DSN     string
	Origin  string

	Org      string
	Email    string
	Password string
	Tokens   auth.Tokens

	Store         bool
	Fixture       bool
	Problem       optimizer.Problem
	AgentStateKey []byte
}

func env(name, fallback string) string {
	if value := os.Getenv(name); value != "" {
		return value
	}

	return fallback
}

func Load() (Config, error) {
	cfg := Config{
		Address:  ":" + env("APP_PORT", "8080"),
		Origin:   os.Getenv("CORS_ORIGIN"),
		Org:      env("BOOTSTRAP_ORG", "default"),
		Email:    os.Getenv("BOOTSTRAP_EMAIL"),
		Password: os.Getenv("BOOTSTRAP_PASSWORD"),
	}

	switch env("SECURITY_MODE", "fixture") {
	case "fixture":
		cfg.Fixture = true
	case "engine":
	default:
		return cfg, fmt.Errorf("SECURITY_MODE must be fixture or engine")
	}

	var err error
	cfg.AgentStateKey, err = agent.StateKeyFromHex(os.Getenv("AGENT_STATE_KEY"))
	if err != nil {
		return cfg, err
	}

	cfg.DSN, err = databaseURL()
	if err != nil {
		return cfg, err
	}

	cfg.Tokens, err = tokenSettings()
	if err != nil {
		return cfg, err
	}

	if err := validateProvider(cfg.Fixture); err != nil {
		return cfg, err
	}

	cfg.Store, err = strconv.ParseBool(env("STORE_CHAT_CONTENT", "false"))
	if err != nil {
		return cfg, fmt.Errorf("STORE_CHAT_CONTENT: %w", err)
	}

	cfg.Problem, err = workerSettings()
	return cfg, err
}

func databaseURL() (string, error) {
	if dsn := os.Getenv("DATABASE_URL"); dsn != "" {
		return dsn, nil
	}

	password := os.Getenv("POSTGRES_PASSWORD")
	if password == "" {
		return "", fmt.Errorf("set DATABASE_URL or POSTGRES_PASSWORD")
	}

	host := env("POSTGRES_HOST", "localhost")
	port := env("POSTGRES_PORT", "5432")
	dsn := url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(env("POSTGRES_USER", "aiguard"), password),
		Host:     net.JoinHostPort(host, port),
		Path:     "/" + env("POSTGRES_DB", "aiguard"),
		RawQuery: "sslmode=disable",
	}

	return dsn.String(), nil
}

func tokenSettings() (auth.Tokens, error) {
	var tokens auth.Tokens
	tokens.Key = []byte(os.Getenv("JWT_SECRET"))
	if len(tokens.Key) < 32 {
		return tokens, fmt.Errorf("JWT_SECRET must be at least 32 bytes")
	}

	var err error
	tokens.Access, err = time.ParseDuration(env("JWT_ACCESS_TTL", "15m"))
	if err != nil || tokens.Access < time.Second {
		return tokens, fmt.Errorf("JWT_ACCESS_TTL must be at least 1s")
	}

	tokens.Refresh, err = time.ParseDuration(env("JWT_REFRESH_TTL", "168h"))
	if err != nil || tokens.Refresh <= tokens.Access {
		return tokens, fmt.Errorf("JWT_REFRESH_TTL must exceed JWT_ACCESS_TTL")
	}

	return tokens, nil
}

func validateProvider(fixture bool) error {
	provider := env("LLM_PROVIDER", "mock")
	if provider == "mock" {
		return nil
	}

	if fixture && (provider != "http" || os.Getenv("LLM_SERVICE_PROVIDER") != "mock") {
		return fmt.Errorf("fixture requires mock or explicitly configured HTTP mock service")
	}

	if os.Getenv("LLM_SERVICE_TOKEN") == "" {
		return fmt.Errorf("set LLM_SERVICE_TOKEN")
	}

	return nil
}

func workerSettings() (optimizer.Problem, error) {
	var problem optimizer.Problem
	budget, err := strconv.Atoi(env("WORKER_BUDGET", "6"))
	if err != nil || budget < 3 || budget > 4096 {
		return problem, fmt.Errorf("WORKER_BUDGET must be between 3 and 4096")
	}

	problem.W = budget

	values := strings.Split(env("DETECTOR_LOADS", "100,240,80"), ",")
	if len(values) != len(problem.A) {
		return problem, fmt.Errorf("DETECTOR_LOADS requires three values")
	}

	for i, raw := range values {
		load, err := strconv.ParseFloat(strings.TrimSpace(raw), 64)
		if err != nil {
			return problem, fmt.Errorf("DETECTOR_LOADS value %d: %w", i+1, err)
		}

		problem.A[i] = load
	}

	return problem, problem.Validate()
}
