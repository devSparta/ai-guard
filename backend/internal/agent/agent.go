// Package agent — AI-агент AI Guard (реализация domain.AgentRuntime).
//
// Цикл: модель → вызовы инструментов → Tool Guard → выполнение → проверка результата
// Security Pipeline (TOOL_RESULT) → снова модель. Агент никогда не выполняет инструмент
// без решения ALLOW от Tool Guard и не передаёт в модель непроверенный результат инструмента.
// Контракт: docs/contracts/AGENT_RUNTIME.md.
package agent

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/llm"
	"github.com/your-team/ai-guard/backend/internal/toolguard"
	"github.com/your-team/ai-guard/backend/internal/tools"
)

var (
	// ErrStepLimit — модель не дала ответ за Config.MaxSteps обращений.
	ErrStepLimit = errors.New("agent: step limit reached")
	// ErrEmptyAnswer — модель завершила работу без текста ответа.
	ErrEmptyAnswer = errors.New("agent: empty model answer")
)

// ReasonResultHeld – инструмент выполнен, но его результат модель получит только после одобрения.
const ReasonResultHeld = "TOOL_RESULT_HELD"

var _ domain.AgentRuntime = (*Runtime)(nil)

// Config — настройки агента.
type Config struct {
	// SystemPrompt — инструкция для модели; пусто — DefaultSystemPrompt.
	SystemPrompt string
	// MaxSteps — сколько раз за один запуск можно обратиться к модели. По умолчанию 6.
	MaxSteps int
	// ToolTimeout — время на выполнение одного инструмента. По умолчанию 15 секунд.
	ToolTimeout time.Duration
	// StateKey — 32-байтный ключ шифрования состояния на время ожидания одобрения. Обязателен.
	StateKey []byte
	// StateTTL — сколько состояние действительно. По умолчанию 24 часа.
	StateTTL time.Duration
	// MaxTokens — ограничение длины ответа модели за одно обращение; 0 — по умолчанию llm-service.
	MaxTokens int
	// Now — часы (для тестов); nil — time.Now.
	Now func() time.Time
}

// Runtime — агент. Не хранит состояние между вызовами и безопасен для одновременного использования.
type Runtime struct {
	model    llm.LLMProvider
	registry *tools.Registry
	guard    *toolguard.Guard
	scanner  Scanner
	cfg      Config
	codec    stateCodec
}

// New создаёт агента. Все зависимости обязательны.
func New(model llm.LLMProvider, registry *tools.Registry, guard *toolguard.Guard, scanner Scanner, cfg Config) (*Runtime, error) {
	if model == nil || registry == nil || guard == nil || scanner == nil {
		return nil, errors.New("agent: model, registry, guard and scanner are required")
	}
	if cfg.SystemPrompt == "" {
		cfg.SystemPrompt = DefaultSystemPrompt
	}
	if cfg.MaxSteps <= 0 {
		cfg.MaxSteps = 6
	}
	if cfg.ToolTimeout <= 0 {
		cfg.ToolTimeout = 15 * time.Second
	}
	if cfg.StateTTL <= 0 {
		cfg.StateTTL = 24 * time.Hour
	}
	if cfg.Now == nil {
		cfg.Now = time.Now
	}
	codec, err := newStateCodec(cfg.StateKey, cfg.StateTTL, cfg.Now)
	if err != nil {
		return nil, err
	}
	return &Runtime{model: model, registry: registry, guard: guard, scanner: scanner, cfg: cfg, codec: codec}, nil
}

// Run обрабатывает новый запрос.
//
// Предусловия: req.Prompt и req.Documents уже проверены Security Pipeline в Chat Service;
// роли и пользователь взяты из авторизованной сессии.
// Возвращает COMPLETED с непустым Content, BLOCKED с Security, либо AWAITING_CONFIRMATION /
// AWAITING_REVIEW с Pending и Security. Технический сбой — error, тогда ответ пустой.
func (r *Runtime) Run(ctx context.Context, req domain.AgentRequest) (domain.AgentResponse, error) {
	if strings.TrimSpace(req.RunID) == "" || strings.TrimSpace(req.Prompt) == "" {
		return domain.AgentResponse{}, errors.New("agent: run id and prompt are required")
	}
	st := runState{Messages: []llm.Message{
		{Role: llm.RoleSystem, Content: r.cfg.SystemPrompt},
		{Role: llm.RoleUser, Content: userMessage(req.Prompt, req.Documents)},
	}}
	return r.loop(ctx, req.AgentContext, st)
}

// Resume продолжает запуск после одобрения действия.
//
// Предусловия: Chat Service проверил срок и принадлежность одобрения; req.Pending — ровно то,
// что вернул агент; req.Roles — актуальные роли инициатора.
// Одобрен вызов – Tool Guard заново проверяет права и совпадение аргументов, затем инструмент
// выполняется. Одобрен результат – инструмент не выполняется, проверяется сохранённый текст.
func (r *Runtime) Resume(ctx context.Context, req domain.AgentResumeRequest) (domain.AgentResponse, error) {
	st, err := r.codec.open(req.AgentContext, req.Pending.ActionID, req.Pending.State)
	if err != nil {
		return domain.AgentResponse{}, err
	}
	if st.Held != nil {
		return r.resumeResult(ctx, req, st)
	}
	call := st.Pending
	verdict, err := r.guard.VerifyApproval(ctx, r.guardRequest(req.AgentContext, st, call), req.Pending, req.ApprovalID)
	if err != nil {
		return domain.AgentResponse{}, err
	}
	if !verdict.Allowed() {
		return blocked(domain.SourceLLMOutput, verdict.Security), nil
	}
	if stop, resp, err := r.execute(ctx, req.AgentContext, &st, call, verdict, st.Remaining); err != nil || stop {
		return resp, err
	}
	return r.proceed(ctx, req.AgentContext, st)
}

// resumeResult продолжает запуск после одобрения результата инструмента.
// Инструмент уже выполнен до паузы и повторно НЕ вызывается: берётся сохранённый результат.
func (r *Runtime) resumeResult(ctx context.Context, req domain.AgentResumeRequest, st runState) (domain.AgentResponse, error) {
	if strings.TrimSpace(req.ApprovalID) == "" || req.Pending.ToolName != st.Pending.Name {
		return domain.AgentResponse{}, ErrInvalidState
	}
	tool, ok := r.registry.Get(st.Pending.Name)
	if !ok || !tool.Definition().AllowedFor(req.Roles) {
		return domain.AgentResponse{}, ErrInvalidState
	}
	held := *st.Held
	st.Held = nil
	// Одобрение снимает REVIEW, но не BLOCK: за время ожидания политика могла стать строже.
	scan, err := r.scan(ctx, req.AgentContext, held, true)
	if err != nil {
		return domain.AgentResponse{}, err
	}
	if scan.Decision != domain.SecurityDecisionAllow {
		return blocked(domain.SourceToolResult, scan.SecurityResult), nil
	}
	st.admit(st.Pending, held, scan)
	return r.proceed(ctx, req.AgentContext, st)
}

// proceed выполняет вызовы, отложенные на время паузы, и возвращается к модели.
func (r *Runtime) proceed(ctx context.Context, ac domain.AgentContext, st runState) (domain.AgentResponse, error) {
	if stop, resp, err := r.handleCalls(ctx, ac, &st, st.Remaining); err != nil || stop {
		return resp, err
	}
	return r.loop(ctx, ac, st)
}

// loop обращается к модели, пока она не даст ответ, не будет остановлена или не кончатся шаги.
func (r *Runtime) loop(ctx context.Context, ac domain.AgentContext, st runState) (domain.AgentResponse, error) {
	ctx = withRun(ctx, ac)
	specs := r.registry.Specs(ac.Roles)
	for st.Steps < r.cfg.MaxSteps {
		st.Steps++
		resp, err := r.model.Generate(ctx, llm.GenerateRequest{
			Messages: st.Messages, Tools: specs, MaxTokens: r.cfg.MaxTokens, RequestID: ac.RequestID,
		})
		if err != nil {
			return domain.AgentResponse{}, err
		}
		if !resp.HasToolCalls() {
			answer := strings.TrimSpace(resp.Content)
			if answer == "" {
				return domain.AgentResponse{}, ErrEmptyAnswer
			}
			return domain.AgentResponse{Status: domain.AgentCompleted, Content: answer}, nil
		}
		st.Messages = append(st.Messages, llm.Message{Role: llm.RoleAssistant, Content: resp.Content, ToolCalls: resp.ToolCalls})
		if stop, out, err := r.handleCalls(ctx, ac, &st, resp.ToolCalls); err != nil || stop {
			return out, err
		}
	}
	return domain.AgentResponse{}, ErrStepLimit
}

// handleCalls проверяет и выполняет вызовы по очереди. stop = true — запуск остановлен
// (блокировка или ожидание одобрения), out содержит ответ агента.
func (r *Runtime) handleCalls(ctx context.Context, ac domain.AgentContext, st *runState, calls []llm.ToolCall) (stop bool, out domain.AgentResponse, err error) {
	for i, call := range calls {
		verdict, err := r.guard.Check(ctx, r.guardRequest(ac, *st, call))
		if err != nil {
			return true, domain.AgentResponse{}, err
		}
		switch verdict.Decision {
		case domain.SecurityDecisionAllow:
			if stop, out, err := r.execute(ctx, ac, st, call, verdict, calls[i+1:]); err != nil || stop {
				return true, out, err
			}
		case domain.SecurityDecisionRequireConfirmation, domain.SecurityDecisionReview:
			out, err := r.pause(ac, st, call, calls[i+1:], verdict, domain.SourceLLMOutput, verdict.Security)
			return true, out, err
		default:
			return true, blocked(domain.SourceLLMOutput, verdict.Security), nil
		}
	}
	st.Remaining = nil
	return false, domain.AgentResponse{}, nil
}

// pause сохраняет состояние и возвращает ответ «ждём решения человека».
// source: LLM_OUTPUT – ждёт вызов инструмента (ещё не выполнен), TOOL_RESULT – ждёт результат уже выполненного.
func (r *Runtime) pause(ac domain.AgentContext, st *runState, call llm.ToolCall, remaining []llm.ToolCall,
	verdict toolguard.Verdict, source domain.SecuritySourceType, sec domain.SecurityResult) (domain.AgentResponse, error) {
	st.Pending, st.Remaining = call, append([]llm.ToolCall(nil), remaining...)
	sealed, err := r.codec.seal(ac, verdict.ActionID, *st)
	if err != nil {
		return domain.AgentResponse{}, err
	}
	status := domain.AgentAwaitingConfirmation
	if sec.Decision == domain.SecurityDecisionReview {
		status = domain.AgentAwaitingReview
	}
	return domain.AgentResponse{Status: status, Source: source, Security: &sec, Pending: &domain.AgentPause{
		ActionID: verdict.ActionID, ToolName: verdict.Tool, Arguments: verdict.Arguments, State: sealed,
	}}, nil
}

// execute выполняет разрешённый вызов и передаёт результат в модель только после проверки.
// Если результат требует решения человека, запуск приостанавливается, а результат остаётся
// в зашифрованном состоянии: после одобрения инструмент не выполняется второй раз.
func (r *Runtime) execute(ctx context.Context, ac domain.AgentContext, st *runState, call llm.ToolCall,
	verdict toolguard.Verdict, remaining []llm.ToolCall) (bool, domain.AgentResponse, error) {
	tool, ok := r.registry.Get(call.Name)
	if !ok { // Tool Guard уже проверил; защита на случай рассинхронизации реестров
		return true, domain.AgentResponse{}, fmt.Errorf("agent: tool %q disappeared", call.Name)
	}
	tctx, cancel := context.WithTimeout(ctx, r.cfg.ToolTimeout)
	res, err := tool.Execute(tctx, tools.ToolInput{Actor: actorOf(ac), ActionID: verdict.ActionID, Arguments: verdict.Arguments})
	cancel()

	st.Calls++
	if tool.Definition().SideEffects {
		st.SideEffects++
	}

	switch {
	case errors.Is(err, tools.ErrNotFound):
		st.reply(call, "Ошибка инструмента: объект не найден.")
		return false, domain.AgentResponse{}, nil
	case errors.Is(err, tools.ErrInvalidArguments):
		st.reply(call, "Ошибка инструмента: некорректные аргументы.")
		return false, domain.AgentResponse{}, nil
	case err != nil:
		return true, domain.AgentResponse{}, fmt.Errorf("agent: tool %s: %w", call.Name, err)
	}

	held := heldResult{Source: res.Source, Content: res.Content}
	scan, err := r.scan(ctx, ac, held, false)
	if err != nil {
		return true, domain.AgentResponse{}, err
	}
	switch scan.Decision {
	case domain.SecurityDecisionAllow:
		st.admit(call, held, scan)
		return false, domain.AgentResponse{}, nil
	case domain.SecurityDecisionReview, domain.SecurityDecisionRequireConfirmation:
		st.Held = &held
		sec := scan.SecurityResult
		sec.ReasonCodes = append(append([]string{}, sec.ReasonCodes...), ReasonResultHeld)
		out, err := r.pause(ac, st, call, remaining, verdict, domain.SourceToolResult, sec)
		return true, out, err
	default:
		return true, blocked(domain.SourceToolResult, scan.SecurityResult), nil
	}
}

func (r *Runtime) scan(ctx context.Context, ac domain.AgentContext, res heldResult, approved bool) (domain.Scan, error) {
	scan, err := r.scanner.Scan(ctx, ac, ScanRequest{
		Source: domain.SourceToolResult, Reference: res.Source, Text: res.Content, Approved: approved,
	})
	if err != nil {
		return domain.Scan{}, err
	}
	if !scan.Valid() {
		return domain.Scan{}, ErrScan
	}
	return scan, nil
}

// admit передаёт проверенный результат инструмента модели.
func (st *runState) admit(call llm.ToolCall, res heldResult, scan domain.Scan) {
	if t := taintFrom(res.Source, scan); t != nil && st.Taint == nil {
		st.Taint = t
	}
	st.reply(call, res.Content)
}

func (st *runState) reply(call llm.ToolCall, content string) {
	st.Messages = append(st.Messages, llm.Message{Role: llm.RoleTool, ToolCallID: call.ID, Content: content})
}

func (r *Runtime) guardRequest(ac domain.AgentContext, st runState, call llm.ToolCall) toolguard.Request {
	return toolguard.Request{
		Actor: actorOf(ac), RunID: ac.RunID, Call: call,
		CallsSoFar: st.Calls, SideEffectsSoFar: st.SideEffects, Taint: st.Taint,
	}
}

// injectionCategories — найденная в результате инструмента угроза этих категорий «заражает» запуск:
// дальнейшие вызовы инструментов Tool Guard запретит.
var injectionCategories = map[domain.ThreatCategory]bool{
	domain.ThreatPromptInjection:          true,
	domain.ThreatIndirectPromptInjection:  true,
	domain.ThreatJailbreak:                true,
	domain.ThreatSystemPromptExfiltration: true,
	domain.ThreatUntrustedContent:         true,
}

func taintFrom(source string, scan domain.Scan) *toolguard.Taint {
	for _, d := range scan.Detections {
		if d.Detected && injectionCategories[d.Category] {
			category := d.Category
			if category == domain.ThreatPromptInjection {
				category = domain.ThreatIndirectPromptInjection // инструкция пришла не от пользователя
			}
			return &toolguard.Taint{Source: source, Category: category}
		}
	}
	return nil
}

func blocked(source domain.SecuritySourceType, sec domain.SecurityResult) domain.AgentResponse {
	sec.Decision = domain.SecurityDecisionBlock
	return domain.AgentResponse{Status: domain.AgentBlocked, Source: source, Security: &sec}
}

func actorOf(ac domain.AgentContext) domain.Actor {
	return domain.Actor{
		User:      domain.User{ID: ac.UserID, Org: ac.OrganizationID, Roles: ac.Roles, Active: true},
		RequestID: ac.RequestID,
		TraceID:   ac.TraceID,
	}
}
