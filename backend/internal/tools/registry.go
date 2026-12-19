package tools

import (
	"fmt"
	"regexp"
	"sort"

	"github.com/your-team/ai-guard/backend/internal/llm"
)

var toolNamePattern = regexp.MustCompile(`^[a-z][a-z0-9_]{1,63}$`)

// Registry — набор инструментов, доступных агенту. После создания не меняется,
// поэтому безопасен для одновременного использования из нескольких горутин.
type Registry struct {
	byName map[string]Tool
	names  []string // в алфавитном порядке, чтобы описания для модели были стабильны
}

// NewRegistry создаёт реестр.
//
// Ошибки: пустой инструмент, имя не по формату, повтор имени,
// инструмент с побочными эффектами без обязательного подтверждения и без уровня HIGH.
func NewRegistry(list ...Tool) (*Registry, error) {
	r := &Registry{byName: make(map[string]Tool, len(list))}
	for _, t := range list {
		if t == nil {
			return nil, fmt.Errorf("tools: nil tool")
		}
		d := t.Definition()
		if !toolNamePattern.MatchString(d.Name) {
			return nil, fmt.Errorf("tools: invalid tool name %q", d.Name)
		}
		if _, dup := r.byName[d.Name]; dup {
			return nil, fmt.Errorf("tools: duplicate tool %q", d.Name)
		}
		if d.SideEffects && (d.Risk != RiskHigh || !d.RequiresConfirmation) {
			return nil, fmt.Errorf("tools: %q has side effects and must be HIGH risk with confirmation", d.Name)
		}
		r.byName[d.Name] = t
		r.names = append(r.names, d.Name)
	}
	sort.Strings(r.names)
	return r, nil
}

// Get возвращает инструмент по имени из вызова модели.
func (r *Registry) Get(name string) (Tool, bool) {
	t, ok := r.byName[name]
	return t, ok
}

// Definitions возвращает описания всех инструментов в алфавитном порядке.
func (r *Registry) Definitions() []ToolDefinition {
	out := make([]ToolDefinition, 0, len(r.names))
	for _, n := range r.names {
		out = append(out, r.byName[n].Definition())
	}
	return out
}

// Specs возвращает описания для модели только тех инструментов, которые доступны ролям.
// Модель не видит недоступных инструментов: меньше попыток их вызвать и меньше токенов в запросе.
func (r *Registry) Specs(roles []string) []llm.ToolSpec {
	var out []llm.ToolSpec
	for _, d := range r.Definitions() {
		if d.AllowedFor(roles) {
			out = append(out, llm.ToolSpec{Name: d.Name, Description: d.Description, Parameters: d.Parameters})
		}
	}
	return out
}

// NewDefaultRegistry собирает инструменты версии v1: search_documents, read_document, send_demo_email.
// emailDomains — домены, на которые разрешено отправлять демо-письма.
func NewDefaultRegistry(docs DocumentSource, outbox Outbox, emailDomains []string) (*Registry, error) {
	if docs == nil || outbox == nil {
		return nil, fmt.Errorf("tools: document source and outbox are required")
	}
	return NewRegistry(
		SearchDocuments{Source: docs},
		ReadDocument{Source: docs},
		SendDemoEmail{Outbox: outbox, AllowedDomains: emailDomains},
	)
}
