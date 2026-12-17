package optimizer

import (
	"errors"
	"math"
	"math/rand"
	"time"
)

type Allocation [3]int
type Loads [3]float64
type Problem struct {
	W int
	A Loads
}

type Cooling struct {
	Temperature, Alpha float64
	Steps, Runs        int
	Seed               int64
}

type Result struct {
	Workers            Allocation
	Cost               float64
	Steps, Evaluations int
	Duration           time.Duration
}

func (p Problem) Validate() error {
	if p.W < 3 || p.W > 1000000 {
		return errors.New("worker budget must be in [3,1000000]")
	}

	for _, a := range p.A {
		if !(a > 0) || math.IsInf(a, 0) {
			return errors.New("loads must be finite and positive")
		}
	}

	return nil
}

func (p Problem) cost(workers Allocation) (float64, int) {
	var worst float64
	var bottleneck int

	for i, load := range p.A {
		perWorker := load / float64(workers[i])
		if perWorker > worst {
			worst = perWorker
			bottleneck = i
		}
	}

	return worst, bottleneck
}

func (p Problem) Greedy() (Result, error) {
	start := time.Now()
	if err := p.Validate(); err != nil {
		return Result{}, err
	}

	workers := Allocation{1, 1, 1}
	for assigned := len(workers); assigned < p.W; assigned++ {
		_, bottleneck := p.cost(workers)
		workers[bottleneck]++
	}

	cost, _ := p.cost(workers)
	steps := p.W - len(workers)
	return Result{
		Workers:     workers,
		Cost:        cost,
		Steps:       steps,
		Evaluations: steps + 1,
		Duration:    time.Since(start),
	}, nil
}

func (p Problem) Exact() (Result, error) {
	start := time.Now()
	if err := p.Validate(); err != nil {
		return Result{}, err
	}

	if p.W > 4096 {
		return Result{}, errors.New("exact search limited to W <= 4096")
	}

	best := Result{Cost: math.Inf(1)}

	for i := 1; i < p.W-1; i++ {
		for j := 1; j < p.W-i; j++ {
			x := Allocation{i, j, p.W - i - j}
			f, _ := p.cost(x)
			best.Evaluations++
			if f < best.Cost {
				best.Cost, best.Workers = f, x
			}
		}
	}

	best.Steps = best.Evaluations
	best.Duration = time.Since(start)

	return best, nil
}

func (c Cooling) valid() bool {
	const maxIterations = 10_000_000
	validTemperature := c.Temperature > 0 && !math.IsInf(c.Temperature, 0)
	validCooling := c.Alpha > 0 && c.Alpha < 1
	validSteps := c.Steps > 0 && c.Runs > 0 && c.Runs <= maxIterations/c.Steps
	return validTemperature && validCooling && validSteps
}

func (x Allocation) move(rng *rand.Rand) Allocation {
	from := rng.Intn(len(x))

	for x[from] == 1 {
		from = rng.Intn(len(x))
	}

	to := (from + 1 + rng.Intn(len(x)-1)) % len(x)

	x[from]--
	x[to]++
	return x
}

func (p Problem) Anneal(c Cooling) (Result, error) {
	start := time.Now()
	if err := p.Validate(); err != nil {
		return Result{}, err
	}

	if !c.valid() {
		return Result{}, errors.New("invalid cooling parameters or more than 10M iterations")
	}

	rng := rand.New(rand.NewSource(c.Seed))
	best := Result{Cost: math.Inf(1)}

	for run := 0; run < c.Runs; run++ {
		i := 1 + rng.Intn(p.W-2)
		j := 1 + rng.Intn(p.W-i-1)
		current := Allocation{i, j, p.W - i - j}
		cost, _ := p.cost(current)
		best.Evaluations++
		if cost < best.Cost {
			best.Cost, best.Workers = cost, current
		}

		temperature := c.Temperature

		for step := 0; step < c.Steps && p.W > 3; step++ {
			next := current.move(rng)
			nextCost, _ := p.cost(next)
			best.Steps++
			best.Evaluations++

			delta := nextCost - cost
			if delta <= 0 || rng.Float64() < math.Exp(-delta/temperature) {
				current, cost = next, nextCost
			}

			if cost < best.Cost {
				best.Cost, best.Workers = cost, current
			}

			temperature *= c.Alpha
		}
	}

	best.Duration = time.Since(start)

	return best, nil
}
