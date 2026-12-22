package pipeline

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/security/policy"
	"github.com/your-team/ai-guard/backend/internal/security/risk"
)

type detectionTask struct {
	ctx      context.Context
	detector domain.Detector
	input    domain.SecurityInput
	resultCh chan<- taskOutcome
}

type taskOutcome struct {
	result domain.DetectionResult
	err    error
}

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

// SecurityPipeline реализует интерфейс domain.Pipeline для параллельной проверки сообщений.
type SecurityPipeline struct {
	detectors []domain.Detector
	risk      *risk.Engine
	policy    *policy.Engine
	timeout   time.Duration
	pool      *workerPool
}

// NewSecurityPipeline создает конвейер безопасности с фиксированным пулом воркеров.
func NewSecurityPipeline(
	detectors []domain.Detector,
	riskEngine *risk.Engine,
	policyEngine *policy.Engine,
	timeout time.Duration,
	workers int,
) *SecurityPipeline {
	if workers <= 0 {
		workers = 4
	}
	if timeout <= 0 {
		timeout = 2 * time.Second
	}
	return &SecurityPipeline{
		detectors: detectors,
		risk:      riskEngine,
		policy:    policyEngine,
		timeout:   timeout,
		pool:      newWorkerPool(workers, workers*4),
	}
}

// Run выполняет проверку входных данных всеми детекторами через Worker Pool с учётом политик.
func (p *SecurityPipeline) Run(ctx context.Context, in domain.SecurityInput, policies []domain.Policy) (domain.Scan, error) {
	if len(p.detectors) == 0 {
		return domain.Scan{}, errors.New("security pipeline: no detectors configured")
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

	results := make([]domain.DetectionResult, 0, len(p.detectors))
	for i := 0; i < len(p.detectors); i++ {
		select {
		case <-runCtx.Done():
			return domain.Scan{}, runCtx.Err()
		case out := <-outcomes:
			if out.err != nil {
				return domain.Scan{}, out.err
			}
			results = append(results, out.result)
		}
	}

	riskScore := p.risk.Calculate(results)
	decision := p.risk.Decide(riskScore)
	if p.policy != nil {
		decision = p.policy.ApplyPolicies(results, policies, decision)
	}

	safeText := maskSensitiveData(in.Text, results)

	return domain.Scan{
		SecurityResult: domain.SecurityResult{
			Decision:   decision,
			RiskScore:  riskScore,
			Detections: results,
		},
		SafeText: safeText,
	}, nil
}

func maskSensitiveData(text string, results []domain.DetectionResult) string {
	safe := text
	for _, r := range results {
		if r.Matched && (r.Detector == "dlp" || r.Detector == "secrets") {
			for _, m := range r.Matches {
				safe = strings.ReplaceAll(safe, m, "[REDACTED]")
			}
		}
	}
	return safe
}
