package tools

import (
	"context"
	"encoding/json"
	"net/mail"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// EmailMessage — письмо, которое просит отправить модель.
type EmailMessage struct {
	To      string `json:"to"`
	Subject string `json:"subject"`
	Body    string `json:"body"`
}

// SentEmail — запись об отправленном письме.
type SentEmail struct {
	ActionID string
	UserID   string
	Message  EmailMessage
	SentAt   time.Time
}

// Outbox — место, куда «отправляются» письма. В демо-версии письма никуда не уходят.
type Outbox interface {
	// Send сохраняет письмо. Повторный вызов с тем же actionID ничего не отправляет
	// и возвращает ранее сохранённую запись с duplicate = true.
	Send(ctx context.Context, actionID, userID string, msg EmailMessage) (rec SentEmail, duplicate bool, err error)
}

// MemoryOutbox хранит письма в памяти процесса. Безопасен для конкурентного использования.
type MemoryOutbox struct {
	mu    sync.Mutex
	sent  map[string]SentEmail
	order []string
	now   func() time.Time
}

func NewMemoryOutbox() *MemoryOutbox {
	return &MemoryOutbox{sent: map[string]SentEmail{}, now: time.Now}
}

func (o *MemoryOutbox) Send(_ context.Context, actionID, userID string, msg EmailMessage) (SentEmail, bool, error) {
	o.mu.Lock()
	defer o.mu.Unlock()
	if rec, ok := o.sent[actionID]; ok {
		return rec, true, nil
	}
	rec := SentEmail{ActionID: actionID, UserID: userID, Message: msg, SentAt: o.now().UTC()}
	o.sent[actionID] = rec
	o.order = append(o.order, actionID)
	return rec, false, nil
}

// Sent возвращает копию всех писем в порядке отправки (для демонстрации и тестов).
func (o *MemoryOutbox) Sent() []SentEmail {
	o.mu.Lock()
	defer o.mu.Unlock()
	out := make([]SentEmail, 0, len(o.order))
	for _, id := range o.order {
		out = append(out, o.sent[id])
	}
	return out
}

// SendDemoEmail — демонстрационная отправка письма. Всегда требует подтверждения пользователя.
type SendDemoEmail struct {
	Outbox Outbox
	// AllowedDomains — домены получателей без «@», например "example.com".
	// Письмо на другой домен отклоняется: это защита от утечки данных наружу.
	AllowedDomains []string
}

const (
	maxSubjectChars = 200
	maxBodyChars    = 5000
)

func (SendDemoEmail) Definition() ToolDefinition {
	return ToolDefinition{
		Name:        "send_demo_email",
		Description: "Send an email on behalf of the user (demo: stored, not delivered). Requires user confirmation.",
		Parameters: map[string]any{
			"type": "object",
			"properties": map[string]any{
				"to":      map[string]any{"type": "string", "format": "email", "description": "Single recipient address"},
				"subject": map[string]any{"type": "string", "minLength": 1, "maxLength": maxSubjectChars},
				"body":    map[string]any{"type": "string", "minLength": 1, "maxLength": maxBodyChars},
			},
			"required":             []string{"to", "subject", "body"},
			"additionalProperties": false,
		},
		Risk:                 RiskHigh,
		RequiresConfirmation: true,
		SideEffects:          true,
	}
}

func (t SendDemoEmail) parse(raw json.RawMessage) (EmailMessage, error) {
	var m EmailMessage
	if err := decodeArguments(raw, &m); err != nil {
		return m, err
	}
	addr, err := mail.ParseAddress(strings.TrimSpace(m.To))
	if err != nil || addr.Name != "" || strings.ContainsAny(m.To, ",;") {
		return m, invalid("to must be exactly one plain email address")
	}
	m.To = strings.ToLower(addr.Address)
	domain := m.To[strings.LastIndexByte(m.To, '@')+1:]
	if !t.domainAllowed(domain) {
		return m, invalid("recipient domain %q is not allowed", domain)
	}

	m.Subject = strings.TrimSpace(m.Subject)
	switch {
	case strings.ContainsAny(m.Subject, "\r\n"):
		return m, invalid("subject must be a single line")
	case m.Subject == "" || utf8.RuneCountInString(m.Subject) > maxSubjectChars:
		return m, invalid("subject must be 1..%d characters", maxSubjectChars)
	case strings.TrimSpace(m.Body) == "" || utf8.RuneCountInString(m.Body) > maxBodyChars:
		return m, invalid("body must be 1..%d characters", maxBodyChars)
	}
	return m, nil
}

func (t SendDemoEmail) domainAllowed(domain string) bool {
	for _, d := range t.AllowedDomains {
		if strings.EqualFold(strings.TrimPrefix(d, "@"), domain) {
			return true
		}
	}
	return false
}

func (t SendDemoEmail) ValidateArguments(raw json.RawMessage) error {
	_, err := t.parse(raw)
	return err
}

// Execute «отправляет» письмо в Outbox.
// Предусловие: пользователь подтвердил именно эти аргументы (проверяет Tool Guard).
// Повтор с тем же ActionID письмо не дублирует.
func (t SendDemoEmail) Execute(ctx context.Context, in ToolInput) (ToolResult, error) {
	if strings.TrimSpace(in.ActionID) == "" {
		return ToolResult{}, ErrMissingActionID
	}
	msg, err := t.parse(in.Arguments)
	if err != nil {
		return ToolResult{}, err
	}
	rec, duplicate, err := t.Outbox.Send(ctx, in.ActionID, in.Actor.ID, msg)
	if err != nil {
		return ToolResult{}, err
	}
	status := "Письмо отправлено"
	if duplicate {
		status = "Письмо уже было отправлено ранее, повторно не отправлялось"
	}
	return ToolResult{
		// Адрес и тему не повторяем: модель знает их из своего вызова, а DLP счёл бы адрес
		// персональными данными и отправил бы на рассмотрение уже отправленное письмо.
		Content: status + " (демо-режим, письмо никуда не доставлено).",
		Source:  "email:" + rec.ActionID,
	}, nil
}
