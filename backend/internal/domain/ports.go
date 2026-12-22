package domain

import (
	"context"
	"time"
)

type SecurityInput struct {
	RequestID  string
	TraceID    string
	UserID     string
	SessionID  string
	SourceType SecuritySourceType
	Text       string
	Metadata   map[string]string
}

type Detector interface {
	Name() string
	Analyze(context.Context, SecurityInput) (DetectionResult, error)
}

type Policy struct {
	ID       string           `json:"id"`
	Version  int              `json:"version"`
	Category ThreatCategory   `json:"category"`
	Decision SecurityDecision `json:"decision"`
	Enabled  bool             `json:"enabled"`
}

type Scan struct {
	SecurityResult
	SafeText string `json:"-"`
}

type Pipeline interface {
	Run(context.Context, SecurityInput, []Policy) (Scan, error)
}

type User struct {
	ID     string   `json:"id"`
	Email  string   `json:"email"`
	Roles  []string `json:"roles"`
	Active bool     `json:"active"`
	Org    string   `json:"-"`
}

type Actor struct {
	User
	RequestID string
	TraceID   string
	LoginID   string
}

func (a Actor) Admin() bool { return len(a.Roles) == 1 && a.Roles[0] == "ADMIN" }
func (a Actor) Analyst() bool {
	return a.Admin() || len(a.Roles) == 1 && a.Roles[0] == "SECURITY_ANALYST"
}

type MessageInput struct {
	ClientID  string   `json:"client_message_id"`
	Content   string   `json:"content"`
	Documents []string `json:"document_ids,omitempty"`
}

type Message struct {
	ID      string `json:"id"`
	Content string `json:"content"`
}

type Pending struct {
	ToolName string           `json:"tool_name,omitempty"`
	ActionID string           `json:"action_id,omitempty"`
	ID       string           `json:"id"`
	Kind     SecurityDecision `json:"kind"`
	Expires  time.Time        `json:"expires_at"`
}

type Reply struct {
	Message  *Message       `json:"message"`
	Security SecurityResult `json:"security"`
	Pending  *Pending       `json:"pending_approval"`
}

type Exchange struct {
	Prompt string
	Answer string
}
