package llm

import (
	"fmt"
	"os"
	"strings"
	"time"
)

// NewFromEnv собирает провайдер по переменным окружения. Вызывается в app/main при сборке.
//
//	LLM_PROVIDER=mock               — без сети
//	LLM_PROVIDER=http               — через llm-service
//	LLM_SERVICE_URL=http://llm-service:8090
//	LLM_SERVICE_TOKEN=...
//	LLM_REQUEST_TIMEOUT=60s
func NewFromEnv() (LLMProvider, error) {
	switch strings.ToLower(os.Getenv("LLM_PROVIDER")) {
	case "", "mock":
		return NewMockProvider(), nil
	case "http", "service", "llm-service":
		url := os.Getenv("LLM_SERVICE_URL")
		if url == "" {
			return nil, fmt.Errorf("LLM_SERVICE_URL is required when LLM_PROVIDER=http")
		}
		timeout := 60 * time.Second
		if v := os.Getenv("LLM_REQUEST_TIMEOUT"); v != "" {
			d, err := time.ParseDuration(v)
			if err != nil {
				return nil, fmt.Errorf("invalid LLM_REQUEST_TIMEOUT: %w", err)
			}
			timeout = d
		}
		return NewHTTPProvider(HTTPConfig{BaseURL: url, Token: os.Getenv("LLM_SERVICE_TOKEN"), Timeout: timeout}), nil
	default:
		return nil, fmt.Errorf("unknown LLM_PROVIDER=%q (want mock|http)", os.Getenv("LLM_PROVIDER"))
	}
}
