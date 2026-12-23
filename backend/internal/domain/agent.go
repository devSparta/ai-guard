package domain

import (
	"context"
	"encoding/json"
)

type AgentRuntime interface {
	Run(ctx context.Context, req AgentRequest) (AgentResponse, error)
	Resume(ctx context.Context, req AgentResumeRequest) (AgentResponse, error)
}

type AgentContext struct {
	RunID          string
	RequestID      string
	TraceID        string
	SessionID      string
	OrganizationID string
	UserID         string
	Roles          []string
}

type AgentRequest struct {
	AgentContext
	Prompt    string
	Documents []AgentDocument
}

type AgentDocument struct {
	ID      string
	Content string
}

type AgentResumeRequest struct {
	AgentContext
	ApprovalID string
	Pending    AgentPause
}

type AgentPause struct {
	ActionID  string
	ToolName  string
	Arguments json.RawMessage
	State     []byte
}

type AgentStatus string

const (
	AgentCompleted            AgentStatus = "COMPLETED"
	AgentBlocked              AgentStatus = "BLOCKED"
	AgentAwaitingConfirmation AgentStatus = "AWAITING_CONFIRMATION"
	AgentAwaitingReview       AgentStatus = "AWAITING_REVIEW"
)

type AgentResponse struct {
	Status AgentStatus
	// Source — что остановило запуск: LLM_OUTPUT (вызов инструмента) или TOOL_RESULT (его результат).
	Source   SecuritySourceType
	Content  string
	Security *SecurityResult
	Pending  *AgentPause
}
