package httpapi

import (
	"net"
	"sync"
	"time"
)

type authWindow struct {
	mu    sync.Mutex
	until time.Time
	hits  map[string]int
}

func (w *authWindow) allow(addr string, now time.Time) bool {
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		host = addr
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	if !now.Before(w.until) {
		w.until = now.Add(time.Minute)
		w.hits = make(map[string]int)
	}

	if w.hits[host] >= 60 || len(w.hits) >= 10000 && w.hits[host] == 0 {
		return false
	}

	w.hits[host]++
	return true
}
