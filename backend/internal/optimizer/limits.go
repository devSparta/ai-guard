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
	limits *Limits
	index  int
}

func (l *Limits) Bind(i int, d domain.Detector) (domain.Detector, error) {
	if i < 0 || i >= len(l.slots) || d == nil {
		return nil, errors.New("invalid detector binding")
	}

	return limited{d, l, i}, nil
}

func (d limited) Analyze(
	ctx context.Context,
	in domain.SecurityInput,
) (domain.DetectionResult, error) {
	release, err := d.limits.Acquire(ctx, d.index)
	if err != nil {
		return domain.DetectionResult{}, err
	}
	defer release()

	return d.Detector.Analyze(ctx, in)
}

func (l *Limits) Acquire(ctx context.Context, index int) (func(), error) {
	if index < 0 || index >= len(l.slots) {
		return nil, errors.New("invalid detector index")
	}
	select {
	case l.slots[index] <- struct{}{}:
		release := func() { <-l.slots[index] }
		if err := ctx.Err(); err != nil {
			release()
			return nil, err
		}
		return release, nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}
