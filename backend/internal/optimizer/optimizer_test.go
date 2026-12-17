package optimizer

import (
	"fmt"
	"math"
	"testing"
)

func TestModel(t *testing.T) {
	p := Problem{6, Loads{100, 240, 80}}
	if f, _ := p.cost(Allocation{2, 2, 2}); f != 120 {
		t.Fatal(f)
	}

	g, _ := p.Greedy()
	if g.Cost != 80 || g.Workers != (Allocation{2, 3, 1}) {
		t.Fatal(g)
	}

	for w := 3; w <= 64; w++ {
		for _, loads := range []Loads{p.A, {1, 1, 1}, {.2, 70, 3}, {13, 9, 23}} {
			q := Problem{w, loads}
			g, _ := q.Greedy()
			e, _ := q.Exact()
			a, err := q.Anneal(Cooling{50, .995, 200, 3, 42})
			x := a.Workers
			if err != nil {
				t.Fatal(err)
			}

			if g.Cost != e.Cost || a.Cost < e.Cost {
				t.Fatalf("problem %v, greedy %v, exact %v, anneal %v", q, g, e, a)
			}

			if x[0]+x[1]+x[2] != w || min(x[0], x[1], x[2]) < 1 {
				t.Fatalf("invalid allocation %v for W=%d", x, w)
			}

			if w == 6 && loads == p.A && a.Cost != 80 {
				t.Fatalf("demo annealing cost: %g", a.Cost)
			}
		}
	}

	for _, bad := range []Problem{{2, p.A}, {4, Loads{1, math.NaN(), 3}}, {3, Loads{0, 1, 2}}} {
		if bad.Validate() == nil {
			t.Fatal(bad)
		}
	}

	if _, err := p.Anneal(Cooling{}); err == nil {
		t.Fatal("invalid schedule")
	}
}

func BenchmarkMethods(b *testing.B) {
	for _, w := range []int{6, 60, 600} {
		p := Problem{w, Loads{100, 240, 80}}
		schedule := Cooling{Temperature: 50, Alpha: 0.995, Steps: 2000, Runs: 10, Seed: 42}
		methods := map[string]func() (Result, error){
			"greedy": p.Greedy,
			"exact":  p.Exact,
			"anneal": func() (Result, error) { return p.Anneal(schedule) },
		}

		for name, run := range methods {
			b.Run(fmt.Sprintf("%s/W%d", name, w), func(b *testing.B) {
				for i := 0; i < b.N; i++ {
					_, _ = run()
				}
			})
		}
	}
}
