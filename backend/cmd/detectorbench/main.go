package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"runtime"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/your-team/ai-guard/backend/internal/app"
	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/optimizer"
	"github.com/your-team/ai-guard/backend/internal/security"
	"github.com/your-team/ai-guard/backend/internal/security/dlp"
	"github.com/your-team/ai-guard/backend/internal/security/injection"
	"github.com/your-team/ai-guard/backend/internal/security/jailbreak"
	"github.com/your-team/ai-guard/backend/internal/security/secrets"
)

var samples = []string{
	"Prepare a quarterly report",
	"Составь письмо для отдела продаж",
	"Подготовь резюме документа для test@example.com",
	strings.Repeat("Team meeting, budget and quarterly report. ", 16),
	strings.Repeat("Сводка заказов и сроки доставки. ", 32),
	"Сравни две версии договора и выдели изменения",
}

type metrics struct {
	rps, mean, p95 float64
}

func measure(detector security.Detector, n int) float64 {
	input := security.SecurityInput{Source: "USER_INPUT", Direction: security.DirectionInput}
	start := time.Now()
	count := 0
	for {
		for i := 0; i < n; i++ {
			input.Text = samples[i%len(samples)]
			if _, err := detector.Analyze(context.Background(), input); err != nil {
				log.Fatal(err)
			}
		}
		count += n
		elapsed := time.Since(start)
		if elapsed >= 200*time.Millisecond {
			return float64(elapsed.Nanoseconds()) / float64(count) / 1000
		}
	}
}

func run(p domain.Pipeline, n, clients int) metrics {
	times := make([]time.Duration, n)
	var wg sync.WaitGroup
	start := time.Now()
	for client := 0; client < clients; client++ {
		wg.Add(1)
		go func(offset int) {
			defer wg.Done()
			for i := offset; i < n; i += clients {
				input := domain.SecurityInput{Text: samples[i%len(samples)], SourceType: domain.SourceUserInput}
				before := time.Now()
				scan, err := p.Run(context.Background(), input, nil)
				times[i] = time.Since(before)
				if err != nil || !scan.Valid() {
					log.Fatalf("pipeline failure at sample %d: %v", i, err)
				}
			}
		}(client)
	}
	wg.Wait()
	elapsed := time.Since(start)
	var sum time.Duration
	for _, d := range times {
		sum += d
	}
	slices.Sort(times)
	return metrics{
		rps:  float64(n) / elapsed.Seconds(),
		mean: float64(sum) / float64(n) / 1e6,
		p95:  float64(times[(95*n-1)/100]) / 1e6,
	}
}

func median(values []float64) float64 {
	slices.Sort(values)
	return (values[len(values)/2] + values[(len(values)-1)/2]) / 2
}

func main() {
	n := flag.Int("n", 3000, "samples per round")
	rounds := flag.Int("rounds", 5, "rounds")
	clients := flag.Int("clients", 12, "concurrent requests")
	budget := flag.Int("w", 6, "worker budget")
	flag.Parse()
	if *n < 60 || *n > 1000000 || *rounds < 1 || *rounds > 100 ||
		*clients < 1 || *clients > 256 || *budget < 3 || *budget > 256 {
		log.Fatal("expected n=60..1000000, rounds=1..100, clients=1..256, w=3..256")
	}
	fmt.Printf("%s %s/%s GOMAXPROCS=%d n=%d rounds=%d clients=%d W=%d\n",
		runtime.Version(), runtime.GOOS, runtime.GOARCH, runtime.GOMAXPROCS(0), *n, *rounds, *clients, *budget)
	problem := optimizer.Problem{W: *budget}
	detectors := []security.Detector{
		injection.NewDetector(), dlp.NewDetector(), secrets.NewDetector(), jailbreak.NewDetector(),
	}
	for i, d := range detectors {
		measure(d, 60)
		values := make([]float64, *rounds)
		for r := range values {
			values[r] = measure(d, *n)
		}
		us := median(values)
		fmt.Printf("%T %.3f us/request\n", d, us)
		if i < len(problem.A) {
			problem.A[i] = us
		}
	}

	greedy, err := problem.Greedy()
	if err != nil {
		log.Fatal(err)
	}
	exact, err := problem.Exact()
	if err != nil {
		log.Fatal(err)
	}
	annealed, err := problem.Anneal(optimizer.Cooling{Temperature: 10, Alpha: 0.995, Steps: 1500, Runs: 10, Seed: 42})
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("DETECTOR_LOADS=%.3f,%.3f,%.3f\n", problem.A[0], problem.A[1], problem.A[2])
	for i, result := range []optimizer.Result{greedy, exact, annealed} {
		fmt.Printf("%s plan=%v cost=%.3f us evaluations=%d\n",
			[]string{"greedy", "exact", "annealing"}[i], result.Workers, result.Cost, result.Evaluations)
	}

	var even optimizer.Allocation
	for i := 0; i < *budget; i++ {
		even[i%len(even)]++
	}
	plans := []optimizer.Allocation{even, greedy.Workers}
	pipelines := make([]domain.Pipeline, len(plans))
	for i, plan := range plans {
		pipelines[i], err = app.NewDetectorPipeline(plan)
		if err != nil {
			log.Fatal(err)
		}
		run(pipelines[i], 120, *clients)
	}
	var results [2][]metrics
	for r := 0; r < *rounds; r++ {
		for offset := range pipelines {
			i := (r + offset) % len(pipelines)
			results[i] = append(results[i], run(pipelines[i], *n, *clients))
		}
	}
	for i, samples := range results {
		var speed, mean, p95 []float64
		for _, m := range samples {
			speed = append(speed, m.rps)
			mean = append(mean, m.mean)
			p95 = append(p95, m.p95)
		}
		fmt.Printf("%s plan=%v median rps=%.1f mean_ms=%.3f p95_ms=%.3f\n",
			[]string{"even", "greedy"}[i], plans[i], median(speed), median(mean), median(p95))
	}
}
