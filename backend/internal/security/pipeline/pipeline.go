package pipeline

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/your-team/ai-guard/backend/internal/security"
	"github.com/your-team/ai-guard/backend/internal/security/risk"
)

type detectionTask struct {
	ctx      context.Context
	detector security.Detector
	input    security.SecurityInput
	resultCh chan<- taskOutcome
}

type taskOutcome struct {
	result security.DetectionResult
	err    error
}

// workerPool реализует архитектурный паттерн Worker Pool для ограничения параллелизма.
type workerPool struct {
	tasks chan detectionTask
}

func newWorkerPool(workerCount, queueSize int) *workerPool {
	wp := &workerPool{
		tasks: make(chan detectionTask, queueSize),
	}
	for i := 0; i < workerCount; i++ {
		go wp.worker()
	}
	return wp
}

func (wp *workerPool) worker() {
	for task := range wp.tasks {
		res, err := task.detector.Analyze(task.ctx, task.input)
		task.resultCh <- taskOutcome{result: res, err: err}
	}
}

func (wp *workerPool) submit(task detectionTask) {
	wp.tasks <- task
}

// SecurityPipeline координирует параллельный запуск детекторов и оценку риска.
type SecurityPipeline struct {
	detectors []security.Detector
	risk      *risk.Engine
	timeout   time.Duration
	pool      *workerPool
}

// NewSecurityPipeline создает конвейер безопасности с фиксированным пулом воркеров.
//
// Параметры:
//   - detectors: список активных детекторов;
//   - riskEngine: движок расчета итогового риска;
//   - timeout: максимальное время ожидания анализа;
//   - workers: размер пула воркеров (паттерн Worker Pool).
func NewSecurityPipeline(detectors []security.Detector, riskEngine *risk.Engine, timeout time.Duration, workers int) *SecurityPipeline {
	if workers <= 0 {
		workers = 4
	}
	if timeout <= 0 {
		timeout = 2 * time.Second
	}
	return &SecurityPipeline{
		detectors: detectors,
		risk:      riskEngine,
		timeout:   timeout,
		pool:      newWorkerPool(workers, workers*4),
	}
}

// Run выполняет проверку входных данных всеми детекторами через Worker Pool.
func (p *SecurityPipeline) Run(ctx context.Context, in security.SecurityInput) (security.PipelineResult, error) {
	if len(p.detectors) == 0 {
		return security.PipelineResult{}, errors.New("security pipeline: no detectors configured")
	}

	runCtx, cancel := context.WithTimeout(ctx, p.timeout)
	defer cancel()

	outcomes := make(chan taskOutcome, len(p.detectors))
	for _, d := range p.detectors {
		p.pool.submit(detectionTask{
			ctx:      runCtx,
			detector: d,
			input:    in,
			resultCh: outcomes,
		})
	}

	results := make([]security.DetectionResult, 0, len(p.detectors))
	for i := 0; i < len(p.detectors); i++ {
		select {
		case <-runCtx.Done():
			return security.PipelineResult{}, runCtx.Err()
		case out := <-outcomes:
			if out.err != nil {
				return security.PipelineResult{}, out.err
			}
			results = append(results, out.result)
		}
	}

	riskScore := p.risk.Calculate(results)
	decision := p.risk.Decide(riskScore)
	maskedText := maskFindings(in.Text, results)

	return security.PipelineResult{
		Results:    results,
		Risk:       riskScore,
		Decision:   decision,
		MaskedText: maskedText,
	}, nil
}

func maskFindings(text string, results []security.DetectionResult) string {
	masked := text
	for _, res := range results {
		if res.Detector == "DLPDetector" || res.Detector == "SecretDetector" {
			for _, f := range res.Findings {
				masked = strings.ReplaceAll(masked, f.Fragment, "[REDACTED]")
			}
		}
	}
	return masked
}

// InputScanner отвечает за проверку входящих сообщений пользователя.
type InputScanner struct {
	pipeline *SecurityPipeline
}

// NewInputScanner создает сканер входящего трафика.
func NewInputScanner(pipeline *SecurityPipeline) *InputScanner {
	return &InputScanner{pipeline: pipeline}
}

// Scan проверяет текст пользователя перед отправкой в LLM.
func (s *InputScanner) Scan(ctx context.Context, text string, userID string) (security.PipelineResult, error) {
	return s.pipeline.Run(ctx, security.SecurityInput{
		Text:      text,
		Source:    "user_chat",
		Direction: security.DirectionInput,
		UserID:    userID,
	})
}

// OutputScanner отвечает за проверку ответов языковой модели перед показом пользователю.
type OutputScanner struct {
	pipeline *SecurityPipeline
}

// NewOutputScanner создает сканер исходящего трафика.
func NewOutputScanner(pipeline *SecurityPipeline) *OutputScanner {
	return &OutputScanner{pipeline: pipeline}
}

// Scan проверяет сгенерированный ответ LLM на утечки и опасный контент.
func (s *OutputScanner) Scan(ctx context.Context, text string) (security.PipelineResult, error) {
	return s.pipeline.Run(ctx, security.SecurityInput{
		Text:      text,
		Source:    "llm_response",
		Direction: security.DirectionOutput,
	})
}
