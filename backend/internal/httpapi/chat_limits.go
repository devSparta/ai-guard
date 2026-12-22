package httpapi

import (
	"strconv"
	"sync"
	"time"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

const (
	userPerMinute  = 60
	orgPerMinute   = 600
	userConcurrent = 4
	orgConcurrent  = 24
)

type chatWindow struct {
	mu     sync.Mutex
	until  time.Time
	hits   map[string]int
	active map[string]int
}

func (w *chatWindow) acquire(a domain.Actor, now time.Time) (func(), string) {
	w.mu.Lock()
	defer w.mu.Unlock()

	if !now.Before(w.until) {
		w.until = now.Add(time.Minute)
		w.hits = make(map[string]int)
	}
	if w.active == nil {
		w.active = make(map[string]int)
	}

	user := a.Org + "/" + a.ID
	if w.hits[user] >= userPerMinute || w.hits[a.Org] >= orgPerMinute {
		return nil, strconv.Itoa(int((w.until.Sub(now) + time.Second - 1) / time.Second))
	}
	if w.active[user] >= userConcurrent || w.active[a.Org] >= orgConcurrent {
		return nil, "1"
	}
	w.hits[user]++
	w.hits[a.Org]++
	w.active[user]++
	w.active[a.Org]++

	return func() {
		w.mu.Lock()
		defer w.mu.Unlock()
		for _, id := range []string{user, a.Org} {
			w.active[id]--
			if w.active[id] == 0 {
				delete(w.active, id)
			}
		}
	}, ""
}
