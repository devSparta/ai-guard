// Package toolguard решает, можно ли выполнить вызов инструмента, который предложила модель.
//
// Агент передаёт каждый ToolCall в Guard.Check и выполняет инструмент только при решении ALLOW.
// REQUIRE_CONFIRMATION и REVIEW означают паузу до одобрения; после одобрения агент вызывает
// Guard.VerifyApproval, который заново проверяет права и сверяет аргументы с одобренными.
// Guard не хранит состояние и безопасен для одновременного использования.
package toolguard

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/llm"
	"github.com/your-team/ai-guard/backend/internal/tools"
)

// Коды причин. TOOL_NOT_FOUND и TOOL_DENIED совпадают с кодами ошибок из ERRORS_AND_EVENTS.md.
const (
	ReasonAllowed              = "TOOL_ALLOWED"
	ReasonNotFound             = "TOOL_NOT_FOUND"
	ReasonDenied               = "TOOL_DENIED"
	ReasonRoleForbidden        = "TOOL_ROLE_FORBIDDEN"
	ReasonInvalidArguments     = "TOOL_INVALID_ARGUMENTS"
	ReasonCallLimit            = "TOOL_CALL_LIMIT"
	ReasonAfterUntrusted       = "TOOL_AFTER_UNTRUSTED_CONTENT"
	ReasonRequiresConfirmation = "TOOL_REQUIRES_CONFIRMATION"
	ReasonPolicyOverride       = "POLICY_OVERRIDE"
	ReasonPolicyEngine         = "POLICY_ENGINE"
	ReasonApprovalMismatch     = "APPROVAL_MISMATCH"
	ReasonApprovalAccepted     = "APPROVAL_ACCEPTED"
)

// ErrPolicyUnavailable — Policy Engine не ответил. Вызов не выполняется (fail closed),
// агент сообщает о техническом сбое.
var ErrPolicyUnavailable = errors.New("toolguard: policy engine unavailable")

// Config — ограничения Tool Guard.
type Config struct {
	// MaxCallsPerRun — сколько вызовов инструментов разрешено на один запрос пользователя.
	MaxCallsPerRun int
	// MaxSideEffectsPerRun — сколько действий с побочным эффектом (письмо) на один запрос.
	MaxSideEffectsPerRun int
	// Overrides — минимальное решение для инструмента из политик организации,
	// например {"read_document": REVIEW}. Ослабить базовое решение инструмента нельзя.
	Overrides map[string]domain.SecurityDecision
}

// DefaultConfig — значения по умолчанию.
func DefaultConfig() Config { return Config{MaxCallsPerRun: 8, MaxSideEffectsPerRun: 1} }

// Taint — признак того, что в этом запуске агент уже получил подозрительное содержимое:
// Security Pipeline нашёл инъекцию в документе или результате инструмента.
type Taint struct {
	Source   string                // например, "document:<id>"
	Category domain.ThreatCategory // обычно INDIRECT_PROMPT_INJECTION
}

// Request — один вызов инструмента на проверку.
type Request struct {
	Actor            domain.Actor // пользователь из авторизованной сессии, с актуальными ролями
	RunID            string       // постоянный идентификатор обработки сообщения
	Call             llm.ToolCall // вызов, предложенный моделью
	CallsSoFar       int          // сколько вызовов уже выполнено в этом запуске
	SideEffectsSoFar int          // сколько из них с побочным эффектом
	Taint            *Taint       // не nil, если в запуске уже было подозрительное содержимое
}

// Verdict — решение по вызову.
type Verdict struct {
	Decision domain.SecurityDecision
	Tool     string
	// ActionID — детерминированный идентификатор действия: один и тот же для того же запуска,
	// инструмента и аргументов. Используется для идемпотентности и в AgentPause.
	ActionID string
	// Arguments — аргументы в каноническом виде (ключи по алфавиту), их и одобряет пользователь.
	Arguments json.RawMessage
	// Security — готовый результат для AgentResponse.Security и событий безопасности.
	Security domain.SecurityResult
}

// Allowed — инструмент можно выполнять сейчас.
func (v Verdict) Allowed() bool { return v.Decision == domain.SecurityDecisionAllow }

// Guard — Tool Guard.
type Guard struct {
	registry *tools.Registry
	policy   PolicyEvaluator
	cfg      Config
}

// New создаёт Guard. Policy Engine обязателен: если внешней политики нет,
// это нужно указать явно через NoExternalPolicy.
func New(registry *tools.Registry, policy PolicyEvaluator, cfg Config) (*Guard, error) {
	if registry == nil || policy == nil {
		return nil, errors.New("toolguard: registry and policy are required")
	}
	if cfg.MaxCallsPerRun <= 0 || cfg.MaxSideEffectsPerRun < 0 {
		return nil, errors.New("toolguard: limits must be positive")
	}
	for tool, d := range cfg.Overrides {
		if _, ok := strictness[d]; !ok {
			return nil, fmt.Errorf("toolguard: unknown override %q for %q", d, tool)
		}
	}
	return &Guard{registry: registry, policy: policy, cfg: cfg}, nil
}

// Check проверяет вызов. Порядок: инструмент существует → роль допущена → аргументы корректны →
// в запуске не было инъекции → не превышены лимиты → строжайшее из решений инструмента,
// политики организации и Policy Engine. Первое BLOCK прекращает проверку.
//
// Ошибка возвращается только при техническом сбое (ErrPolicyUnavailable); отказ — это Verdict с BLOCK.
func (g *Guard) Check(ctx context.Context, req Request) (Verdict, error) {
	name := req.Call.Name
	args, err := canonicalArguments(req.Call.Arguments)
	v := Verdict{Tool: name, Arguments: args, ActionID: actionID(req.RunID, name, args)}

	tool, ok := g.registry.Get(name)
	if !ok {
		return v.block(domain.ThreatUnsafeToolCall, domain.SeverityHigh, ReasonNotFound), nil
	}
	def := tool.Definition()
	if !def.AllowedFor(req.Actor.Roles) {
		return v.block(domain.ThreatExcessivePrivilege, domain.SeverityHigh, ReasonDenied, ReasonRoleForbidden), nil
	}
	if err != nil {
		return v.block(domain.ThreatUnsafeToolCall, domain.SeverityMedium, ReasonDenied, ReasonInvalidArguments), nil
	}
	if err := tool.ValidateArguments(args); err != nil {
		return v.block(domain.ThreatUnsafeToolCall, domain.SeverityMedium, ReasonDenied, ReasonInvalidArguments), nil
	}
	if req.Taint != nil {
		category := req.Taint.Category
		if category == "" {
			category = domain.ThreatIndirectPromptInjection
		}
		return v.block(category, domain.SeverityCritical, ReasonDenied, ReasonAfterUntrusted), nil
	}
	if req.CallsSoFar >= g.cfg.MaxCallsPerRun ||
		def.SideEffects && req.SideEffectsSoFar >= g.cfg.MaxSideEffectsPerRun {
		return v.block(domain.ThreatPolicyViolation, domain.SeverityMedium, ReasonDenied, ReasonCallLimit), nil
	}

	decision, reasons := domain.SecurityDecisionAllow, []string{}
	if def.RequiresConfirmation {
		decision, reasons = domain.SecurityDecisionRequireConfirmation, append(reasons, ReasonRequiresConfirmation)
	}
	if o, ok := g.cfg.Overrides[name]; ok && stricter(o, decision) {
		decision, reasons = o, append(reasons, ReasonPolicyOverride)
	}

	var argMap map[string]any
	_ = json.Unmarshal(args, &argMap)
	pd, err := g.policy.EvaluateTool(ctx, req.Actor, name, argMap)
	if err != nil {
		return Verdict{}, fmt.Errorf("%w: %v", ErrPolicyUnavailable, err)
	}
	if _, known := strictness[pd]; !known {
		pd = domain.SecurityDecisionBlock // неизвестное решение трактуем как запрет
	}
	if stricter(pd, decision) {
		decision, reasons = pd, append(reasons, ReasonPolicyEngine)
	}

	switch decision {
	case domain.SecurityDecisionBlock:
		return v.block(domain.ThreatPolicyViolation, domain.SeverityHigh, append([]string{ReasonDenied}, reasons...)...), nil
	case domain.SecurityDecisionAllow, domain.SecurityDecisionAllowWithMasking:
		decision = domain.SecurityDecisionAllow
		if len(reasons) == 0 {
			reasons = []string{ReasonAllowed}
		}
	}
	return v.decide(decision, def.Risk, domain.ThreatUnsafeToolCall, reasons), nil
}

// VerifyApproval повторно проверяет действие после одобрения (AgentRuntime.Resume).
//
// Действие разрешается, только если инструмент, аргументы и ActionID совпадают с одобренными,
// а текущие права и политики по-прежнему не запрещают его. Подтверждение или рассмотрение,
// которое требовалось раньше, считается выполненным. Изменение получателя или текста письма —
// это другое действие: APPROVAL_MISMATCH и BLOCK.
func (g *Guard) VerifyApproval(ctx context.Context, req Request, approved domain.AgentPause, approvalID string) (Verdict, error) {
	v, err := g.Check(ctx, req)
	if err != nil {
		return Verdict{}, err
	}
	approvedArgs, argErr := canonicalRaw(approved.Arguments)
	switch {
	case strings.TrimSpace(approvalID) == "",
		approved.ToolName != req.Call.Name,
		argErr != nil || string(approvedArgs) != string(v.Arguments),
		approved.ActionID != v.ActionID:
		return v.block(domain.ThreatPolicyViolation, domain.SeverityHigh, ReasonDenied, ReasonApprovalMismatch), nil
	}
	if v.Decision == domain.SecurityDecisionRequireConfirmation || v.Decision == domain.SecurityDecisionReview {
		v.Decision = domain.SecurityDecisionAllow
		v.Security.Decision = domain.SecurityDecisionAllow
		v.Security.ReasonCodes = append(v.Security.ReasonCodes, ReasonApprovalAccepted)
		if len(v.Security.Detections) > 0 {
			v.Security.Detections[0].ReasonCodes = v.Security.ReasonCodes
		}
	}
	return v, nil
}

// --------------------------------------- решения ---------------------------------------

var strictness = map[domain.SecurityDecision]int{
	domain.SecurityDecisionAllow:               0,
	domain.SecurityDecisionAllowWithMasking:    0,
	domain.SecurityDecisionRequireConfirmation: 1,
	domain.SecurityDecisionReview:              2,
	domain.SecurityDecisionBlock:               3,
}

func stricter(a, b domain.SecurityDecision) bool { return strictness[a] > strictness[b] }

var allowScore = map[tools.RiskLevel]int{tools.RiskLow: 10, tools.RiskMedium: 25, tools.RiskHigh: 40}

func (v Verdict) block(category domain.ThreatCategory, severity domain.Severity, reasons ...string) Verdict {
	score := 90
	if severity == domain.SeverityCritical {
		score = 100
	}
	return v.with(domain.SecurityDecisionBlock, score, severity, category, reasons)
}

func (v Verdict) decide(d domain.SecurityDecision, risk tools.RiskLevel, category domain.ThreatCategory, reasons []string) Verdict {
	score := map[domain.SecurityDecision]int{
		domain.SecurityDecisionRequireConfirmation: 60,
		domain.SecurityDecisionReview:              75,
	}[d]
	if d == domain.SecurityDecisionAllow {
		score = allowScore[risk]
	}
	return v.with(d, score, severityFor(score), category, reasons)
}

func (v Verdict) with(d domain.SecurityDecision, score int, sev domain.Severity, category domain.ThreatCategory, reasons []string) Verdict {
	v.Decision = d
	v.Security = domain.SecurityResult{
		RiskScore:   score,
		Severity:    sev,
		Decision:    d,
		ReasonCodes: reasons,
		Detections: []domain.DetectionResult{{
			Detector:    "tool_guard",
			Category:    category,
			Detected:    d != domain.SecurityDecisionAllow,
			Score:       score,
			Confidence:  1,
			Severity:    sev,
			ReasonCodes: reasons,
			// в Preview только имя инструмента и названия аргументов: значения могут содержать данные пользователя
			Evidence: []domain.Evidence{{Kind: "tool_call", Preview: preview(v.Tool, v.Arguments)}},
		}},
	}
	return v
}

func severityFor(score int) domain.Severity {
	switch {
	case score < 30:
		return domain.SeverityLow
	case score < 60:
		return domain.SeverityMedium
	case score < 85:
		return domain.SeverityHigh
	}
	return domain.SeverityCritical
}

// ----------------------------------- канонизация -----------------------------------

func canonicalArguments(args map[string]any) (json.RawMessage, error) {
	if args == nil {
		args = map[string]any{}
	}
	// llm-service кладёт сюда _raw или _value, если модель вернула некорректный JSON
	if _, broken := args["_raw"]; broken {
		return json.RawMessage(`{}`), errors.New("model returned malformed arguments")
	}
	return json.Marshal(args) // encoding/json сортирует ключи map
}

func canonicalRaw(raw json.RawMessage) (json.RawMessage, error) {
	var m map[string]any
	if err := json.Unmarshal(raw, &m); err != nil {
		return nil, err
	}
	return canonicalArguments(m)
}

func actionID(runID, tool string, args json.RawMessage) string {
	sum := sha256.Sum256([]byte(runID + "\x00" + tool + "\x00" + string(args)))
	return "act_" + hex.EncodeToString(sum[:12])
}

func preview(tool string, args json.RawMessage) string {
	var m map[string]any
	_ = json.Unmarshal(args, &m)
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return fmt.Sprintf("%s(%s)", tool, strings.Join(keys, ", "))
}
