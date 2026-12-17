package optimizer

import (
	"context"
	"errors"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

type Limits struct{ slots [3]chan struct{} }

func NewLimits(x Allocation) (*Limits, error) {
	l := &Limits{}

	for i, n := range x {
		if n < 1 || n > 4096 {
			return nil, errors.New("invalid capacity")
		}

		l.slots[i] = make(chan struct{}, n)
	}

	return l, nil
}

type limited struct {
	domain.Detector
	slots chan struct{}
}

func (l *Limits) Bind(i int, d domain.Detector) (domain.Detector, error) {
	if i < 0 || i >= len(l.slots) || d == nil {
		return nil, errors.New("invalid detector binding")
	}

	return limited{d, l.slots[i]}, nil
}

func (d limited) Analyze(
	ctx context.Context,
	in domain.SecurityInput,
) (domain.DetectionResult, error) {
	select {
	case d.slots <- struct{}{}:
		defer func() { <-d.slots }()

	case <-ctx.Done():
		return domain.DetectionResult{}, ctx.Err()
	}

	if err := ctx.Err(); err != nil {
		return domain.DetectionResult{}, err
	}

	return d.Detector.Analyze(ctx, in)
}
