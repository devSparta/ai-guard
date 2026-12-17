package optimizer

import (
	"context"
	"errors"
	"testing"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

type stub struct{ domain.Detector }

func (stub) Analyze(context.Context, domain.SecurityInput) (domain.DetectionResult, error) {
	return domain.DetectionResult{}, nil
}

func TestSharedCapacity(t *testing.T) {
	limits, err := NewLimits(Allocation{2, 3, 1})
	if err != nil {
		t.Fatal(err)
	}

	d, err := limits.Bind(2, stub{})
	if err != nil {
		t.Fatal(err)
	}

	if cap(limits.slots[0]) != 2 || cap(limits.slots[1]) != 3 || cap(limits.slots[2]) != 1 {
		t.Fatal("incorrect allocation")
	}

	limits.slots[2] <- struct{}{}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err = d.Analyze(ctx, domain.SecurityInput{}); !errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}

	<-limits.slots[2]
	_, err = d.Analyze(context.Background(), domain.SecurityInput{})
	if err != nil || len(limits.slots[2]) != 0 {
		t.Fatal("slot not released", err)
	}
}
