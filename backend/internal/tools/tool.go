// Package tools содержит инструменты AI-агента и их реестр.
//
// Инструмент только описывает себя (ToolDefinition) и выполняет действие (Execute).
// Решение, можно ли его выполнить, принимает Tool Guard: агент никогда не вызывает
// Execute напрямую. Результат инструмента (ToolResult.Content) — недоверенные данные:
// перед передачей в модель он обязан пройти Security Pipeline с источником TOOL_RESULT.
package tools

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

// Tool — контракт инструмента (docs/contracts/STUDENT_4_AGENT_DEVOPS.md).
type Tool interface {
	// Definition возвращает неизменяемое описание инструмента.
	Definition() ToolDefinition

	// Execute выполняет действие.
	//
	// Предусловия: вызов разрешён Tool Guard; input.Arguments прошли ValidateArguments;
	// для инструментов с SideEffects задан непустой input.ActionID.
	// Постусловия: повторный вызов с тем же ActionID не повторяет побочный эффект.
	// Ошибки: ErrInvalidArguments, ErrNotFound или техническая ошибка хранилища.
	Execute(ctx context.Context, input ToolInput) (ToolResult, error)

	// ValidateArguments проверяет аргументы без выполнения действия.
	// Tool Guard вызывает его до проверки политик и до запроса подтверждения.
	ValidateArguments(raw json.RawMessage) error
}

// RiskLevel — уровень риска инструмента для Tool Guard и Policy Engine.
type RiskLevel string

const (
	RiskLow    RiskLevel = "LOW"    // только чтение данных пользователя
	RiskMedium RiskLevel = "MEDIUM" // чтение с раскрытием содержимого
	RiskHigh   RiskLevel = "HIGH"   // действие во внешнем мире
)

// ToolDefinition — описание инструмента.
type ToolDefinition struct {
	// Name — уникальное имя: строчные латинские буквы, цифры и «_», 2–64 символа.
	Name string
	// Description — описание для модели (на английском: модели лучше понимают его).
	Description string
	// Parameters — JSON Schema аргументов, передаётся модели.
	Parameters map[string]any
	Risk       RiskLevel
	// RequiresConfirmation — выполнять только после подтверждения пользователем.
	RequiresConfirmation bool
	// SideEffects — инструмент меняет что-то вне AI Guard; нужен ActionID.
	SideEffects bool
	// AllowedRoles — роли, которым инструмент доступен; пусто — всем авторизованным.
	AllowedRoles []string
}

// AllowedFor сообщает, доступен ли инструмент пользователю с данными ролями.
func (d ToolDefinition) AllowedFor(roles []string) bool {
	if len(d.AllowedRoles) == 0 {
		return true
	}
	for _, have := range roles {
		for _, want := range d.AllowedRoles {
			if have == want {
				return true
			}
		}
	}
	return false
}

// ToolInput — данные одного вызова.
type ToolInput struct {
	// Actor — пользователь, от имени которого выполняется вызов (из авторизованной сессии).
	Actor domain.Actor
	// ActionID — идентификатор действия для идемпотентности (обязателен при SideEffects).
	ActionID string
	// Arguments — аргументы от модели: ровно один JSON-объект.
	Arguments json.RawMessage
}

// ToolResult — результат вызова.
type ToolResult struct {
	// Content — текст для модели. Недоверенные данные: только через Security Pipeline.
	Content string
	// Source — откуда получены данные (например, "document:<id>"), для событий безопасности.
	Source string
	// Truncated — содержимое обрезано по лимиту размера.
	Truncated bool
}

var (
	ErrInvalidArguments = errors.New("tools: invalid arguments")
	ErrUnknownTool      = errors.New("tools: unknown tool")
	ErrNotFound         = errors.New("tools: not found")
	ErrMissingActionID  = errors.New("tools: action id is required for tools with side effects")
)

const maxArgumentsBytes = 16 << 10

// decodeArguments строго разбирает аргументы: ровно один JSON-объект,
// без неизвестных полей и лишних данных после него.
func decodeArguments(raw json.RawMessage, dst any) error {
	if len(raw) > maxArgumentsBytes {
		return fmt.Errorf("%w: arguments larger than %d bytes", ErrInvalidArguments, maxArgumentsBytes)
	}
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || trimmed[0] != '{' {
		return fmt.Errorf("%w: arguments must be a JSON object", ErrInvalidArguments)
	}
	dec := json.NewDecoder(bytes.NewReader(trimmed))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return fmt.Errorf("%w: %v", ErrInvalidArguments, err)
	}
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		return fmt.Errorf("%w: unexpected data after JSON object", ErrInvalidArguments)
	}
	return nil
}

func invalid(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrInvalidArguments, fmt.Sprintf(format, args...))
}
