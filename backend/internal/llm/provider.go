// Package llm — граница между AI Guard и внешней языковой моделью.
//
// Backend и Agent зависят только от интерфейса LLMProvider (см. CONTRACT_FREEZE).
// Реализации:
//   - HTTPProvider — вызывает Python-сервис llm-service, который держит API-ключ;
//   - MockProvider — детерминированная модель для unit-тестов без сети.
package llm

import (
	"context"
	"errors"
	"fmt"
)

// LLMProvider — контракт, который ожидает backend (docs/contracts/STUDENT_1_BACKEND.md).
type LLMProvider interface {
	Name() string
	Generate(ctx context.Context, req GenerateRequest) (GenerateResponse, error)
}

type Role string

const (
	RoleSystem    Role = "system"
	RoleUser      Role = "user"
	RoleAssistant Role = "assistant"
	RoleTool      Role = "tool"
)

type Message struct {
	Role       Role       `json:"role"`
	Content    string     `json:"content"`
	ToolCalls  []ToolCall `json:"tool_calls,omitempty"`
	ToolCallID string     `json:"tool_call_id,omitempty"`
}

// ToolSpec — описание инструмента для модели. Сам инструмент модель НЕ вызывает:
// она лишь предлагает ToolCall, который Agent обязан отправить в Tool Guard.
type ToolSpec struct {
	Name        string         `json:"name"`
	Description string         `json:"description,omitempty"`
	Parameters  map[string]any `json:"parameters,omitempty"`
}

type ToolCall struct {
	ID        string         `json:"id"`
	Name      string         `json:"name"`
	Arguments map[string]any `json:"arguments"`
}

type GenerateRequest struct {
	Messages    []Message  `json:"messages"`
	Tools       []ToolSpec `json:"tools,omitempty"`
	Model       string     `json:"model,omitempty"`
	Temperature *float64   `json:"temperature,omitempty"`
	MaxTokens   int        `json:"max_tokens,omitempty"`
	RequestID   string     `json:"request_id,omitempty"`
}

type Usage struct {
	PromptTokens     int `json:"prompt_tokens"`
	CompletionTokens int `json:"completion_tokens"`
	TotalTokens      int `json:"total_tokens"`
}

type GenerateResponse struct {
	Content      string     `json:"content"`
	ToolCalls    []ToolCall `json:"tool_calls"`
	FinishReason string     `json:"finish_reason"`
	Model        string     `json:"model"`
	Provider     string     `json:"provider"`
	Usage        Usage      `json:"usage"`
	LatencyMS    int64      `json:"latency_ms"`
}

// HasToolCalls — модель хочет вызвать инструменты, ответ ещё не финальный.
func (r GenerateResponse) HasToolCalls() bool { return len(r.ToolCalls) > 0 }

// Коды ошибок совпадают с docs/contracts/ERRORS_AND_EVENTS.md.
const (
	CodeLLMUnavailable  = "LLM_UNAVAILABLE"
	CodeRateLimited     = "RATE_LIMITED"
	CodeValidationError = "VALIDATION_ERROR"
	CodeUnauthorized    = "UNAUTHORIZED"
)

var (
	ErrUnavailable    = errors.New("llm unavailable")
	ErrRateLimited    = errors.New("llm rate limited")
	ErrInvalidRequest = errors.New("llm invalid request")
)

// Error — ошибка LLM-подсистемы. Используйте errors.Is(err, llm.ErrUnavailable)
// в HTTP-слое, чтобы вернуть клиенту API error с нужным code.
type Error struct {
	Code       string
	Message    string
	HTTPStatus int
	Retryable  bool
	kind       error
}

func (e *Error) Error() string { return fmt.Sprintf("llm: %s: %s", e.Code, e.Message) }
func (e *Error) Unwrap() error { return e.kind }

func newError(code, msg string, status int, retryable bool) *Error {
	kind := ErrUnavailable
	switch code {
	case CodeRateLimited:
		kind = ErrRateLimited
	case CodeValidationError:
		kind = ErrInvalidRequest
	}
	return &Error{Code: code, Message: msg, HTTPStatus: status, Retryable: retryable, kind: kind}
}
