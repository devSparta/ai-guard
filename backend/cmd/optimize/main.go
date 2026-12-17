// Задача оптимизации (лабораторная)
package main

import (
	"flag"
	"fmt"
	"log"

	"github.com/your-team/ai-guard/backend/internal/optimizer"
)

func main() {
	var p optimizer.Problem
	var c optimizer.Cooling
	flag.IntVar(&p.W, "w", 6, "total workers")

	for i, v := range []float64{100, 240, 80} {
		flag.Float64Var(&p.A[i], fmt.Sprintf("a%d", i+1), v, "single-worker load")
	}

	flag.IntVar(&c.Runs, "runs", 10, "annealing restarts")
	flag.IntVar(&c.Steps, "steps", 2000, "iterations per run")
	flag.Float64Var(&c.Temperature, "t", 50, "initial temperature")
	flag.Float64Var(&c.Alpha, "alpha", .995, "cooling factor")
	flag.Int64Var(&c.Seed, "seed", 42, "random seed")
	flag.Parse()

	fmt.Println("method,pi,dlp,secret,F,steps,evaluations,ns")

	r, err := p.Greedy()
	show("greedy", r, err)

	r, err = p.Anneal(c)
	show("anneal", r, err)
	if p.W <= 4096 {
		r, err = p.Exact()
		show("exact", r, err)
	}
}

func show(method string, r optimizer.Result, err error) {
	if err != nil {
		log.Fatal(err)
	}

	fmt.Printf("%s,%d,%d,%d,%.8g,%d,%d,%d\n",
		method, r.Workers[0], r.Workers[1], r.Workers[2],
		r.Cost, r.Steps, r.Evaluations, r.Duration.Nanoseconds(),
	)
}
