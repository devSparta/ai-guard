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
// Tool Guard заново проверяет права и совпадение аргументов с одобренными.
func (r *Runtime) Resume(ctx context.Context, req domain.AgentResumeRequest) (domain.AgentResponse, error) {
	st, err := r.codec.open(req.AgentContext, req.Pending.ActionID, req.Pending.State)
	if err != nil {
		return domain.AgentResponse{}, err
	}
	call := st.Pending
	verdict, err := r.guard.VerifyApproval(ctx, r.guardRequest(req.AgentContext, st, call), req.Pending, req.ApprovalID)
	if err != nil {
		return domain.AgentResponse{}, err
	}
	if !verdict.Allowed() {
		return blocked(verdict.Security), nil
	}
	if stop, resp, err := r.execute(ctx, req.AgentContext, &st, call, verdict); err != nil || stop {
		return resp, err
	}
	if stop, resp, err := r.handleCalls(ctx, req.AgentContext, &st, st.Remaining); err != nil || stop {
		return resp, err
	}
	return r.loop(ctx, req.AgentContext, st)
}

// loop обращается к модели, пока она не даст ответ, не будет остановлена или не кончатся шаги.
func (r *Runtime) loop(ctx context.Context, ac domain.AgentContext, st runState) (domain.AgentResponse, error) {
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
			if stop, out, err := r.execute(ctx, ac, st, call, verdict); err != nil || stop {
				return true, out, err
			}
		case domain.SecurityDecisionRequireConfirmation, domain.SecurityDecisionReview:
			st.Pending, st.Remaining = call, append([]llm.ToolCall(nil), calls[i+1:]...)
			sealed, err := r.codec.seal(ac, verdict.ActionID, *st)
			if err != nil {
				return true, domain.AgentResponse{}, err
			}
			status := domain.AgentAwaitingConfirmation
			if verdict.Decision == domain.SecurityDecisionReview {
				status = domain.AgentAwaitingReview
			}
			sec := verdict.Security
			return true, domain.AgentResponse{Status: status, Security: &sec, Pending: &domain.AgentPause{
				ActionID: verdict.ActionID, ToolName: verdict.Tool, Arguments: verdict.Arguments, State: sealed,
			}}, nil
		default:
			return true, blocked(verdict.Security), nil
		}
	}
	st.Remaining = nil
	return false, domain.AgentResponse{}, nil
}

// execute выполняет разрешённый вызов и передаёт результат в модель только после проверки.
func (r *Runtime) execute(ctx context.Context, ac domain.AgentContext, st *runState, call llm.ToolCall, verdict toolguard.Verdict) (bool, domain.AgentResponse, error) {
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

	var content string
	switch {
	case errors.Is(err, tools.ErrNotFound):
		content = "Ошибка инструмента: объект не найден."
	case errors.Is(err, tools.ErrInvalidArguments):
		content = "Ошибка инструмента: некорректные аргументы."
	case err != nil:
		return true, domain.AgentResponse{}, fmt.Errorf("agent: tool %s: %w", call.Name, err)
	default:
		scan, err := r.scanner.Scan(ctx, ac, domain.SourceToolResult, res.Source, res.Content)
		if err != nil {
			return true, domain.AgentResponse{}, err
		}
		if err := validScan(scan); err != nil {
			return true, domain.AgentResponse{}, err
		}
		switch scan.Decision {
		case domain.SecurityDecisionBlock:
			return true, blocked(scan.SecurityResult), nil
		case domain.SecurityDecisionAllowWithMasking:
			content = scan.SafeText
			if strings.TrimSpace(content) == "" {
				content = "[содержимое скрыто политикой безопасности]"
			}
		case domain.SecurityDecisionReview, domain.SecurityDecisionRequireConfirmation:
			content = "[содержимое скрыто: Security Pipeline передал его на проверку специалисту]"
			st.Taint = taintFrom(res.Source, scan, true)
		default:
			content = res.Content
		}
		if t := taintFrom(res.Source, scan, false); t != nil && st.Taint == nil {
			st.Taint = t
		}
	}
	st.Messages = append(st.Messages, llm.Message{Role: llm.RoleTool, ToolCallID: call.ID, Content: content})
	return false, domain.AgentResponse{}, nil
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

func taintFrom(source string, scan domain.Scan, always bool) *toolguard.Taint {
	for _, d := range scan.Detections {
		if d.Detected && injectionCategories[d.Category] {
			category := d.Category
			if category == domain.ThreatPromptInjection {
				category = domain.ThreatIndirectPromptInjection // инструкция пришла не от пользователя
			}
			return &toolguard.Taint{Source: source, Category: category}
		}
	}
	if always {
		return &toolguard.Taint{Source: source, Category: domain.ThreatUntrustedContent}
	}
	return nil
}

func blocked(sec domain.SecurityResult) domain.AgentResponse {
	sec.Decision = domain.SecurityDecisionBlock
	return domain.AgentResponse{Status: domain.AgentBlocked, Security: &sec}
}

func actorOf(ac domain.AgentContext) domain.Actor {
	return domain.Actor{
		User:      domain.User{ID: ac.UserID, Org: ac.OrganizationID, Roles: ac.Roles, Active: true},
		RequestID: ac.RequestID,
		TraceID:   ac.TraceID,
	}
}
