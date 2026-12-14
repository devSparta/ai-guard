package llm

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// HTTPProvider вызывает Python llm-service (POST /v1/generate).
// Ретраи 429/5xx выполняет сам llm-service, здесь их нет, чтобы не умножать задержку.
type HTTPProvider struct {
	baseURL string
	token   string
	client  *http.Client
}

type HTTPConfig struct {
	BaseURL string        // например http://llm-service:8090
	Token   string        // LLM_SERVICE_TOKEN
	Timeout time.Duration // общий таймаут запроса, по умолчанию 60s
}

func NewHTTPProvider(cfg HTTPConfig) *HTTPProvider {
	if cfg.Timeout <= 0 {
		cfg.Timeout = 60 * time.Second
	}
	return &HTTPProvider{
		baseURL: strings.TrimRight(cfg.BaseURL, "/"),
		token:   cfg.Token,
		client:  &http.Client{Timeout: cfg.Timeout},
	}
}

func (p *HTTPProvider) Name() string { return "llm-service" }

func (p *HTTPProvider) Generate(ctx context.Context, req GenerateRequest) (GenerateResponse, error) {
	if len(req.Messages) == 0 {
		return GenerateResponse{}, newError(CodeValidationError, "messages must not be empty", http.StatusBadRequest, false)
	}

	body, err := json.Marshal(req)
	if err != nil {
		return GenerateResponse{}, fmt.Errorf("llm: marshal request: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, p.baseURL+"/v1/generate", bytes.NewReader(body))
	if err != nil {
		return GenerateResponse{}, fmt.Errorf("llm: build request: %w", err)
	}
	httpReq.Header.Set("Content-Type", "application/json")
	if p.token != "" {
		httpReq.Header.Set("X-Service-Token", p.token)
	}
	if req.RequestID != "" {
		httpReq.Header.Set("X-Request-ID", req.RequestID)
	}

	resp, err := p.client.Do(httpReq)
	if err != nil {
		if errors.Is(err, context.Canceled) {
			return GenerateResponse{}, err
		}
		return GenerateResponse{}, newError(CodeLLMUnavailable, "llm-service unreachable: "+err.Error(), http.StatusBadGateway, true)
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return GenerateResponse{}, newError(CodeLLMUnavailable, "read llm-service response: "+err.Error(), http.StatusBadGateway, true)
	}

	if resp.StatusCode != http.StatusOK {
		return GenerateResponse{}, decodeError(resp.StatusCode, raw)
	}

	var out GenerateResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return GenerateResponse{}, newError(CodeLLMUnavailable, "invalid llm-service response", http.StatusBadGateway, false)
	}
	return out, nil
}

func decodeError(status int, raw []byte) error {
	var env struct {
		Error struct {
			Code    string         `json:"code"`
			Message string         `json:"message"`
			Details map[string]any `json:"details"`
		} `json:"error"`
	}
	if json.Unmarshal(raw, &env) != nil || env.Error.Code == "" {
		return newError(CodeLLMUnavailable, fmt.Sprintf("llm-service status %d", status), http.StatusBadGateway, status >= 500)
	}
	retryable, _ := env.Error.Details["retryable"].(bool)
	return newError(env.Error.Code, env.Error.Message, status, retryable)
}
