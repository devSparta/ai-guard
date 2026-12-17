package httpapi

import (
	"testing"
	"time"
)

func TestLoginWindow(t *testing.T) {
	var w authWindow
	now := time.Now()

	for range 60 {
		if !w.allow("127.0.0.1:1234", now) {
			t.Fatal("blocked too early")
		}
	}

	if w.allow("127.0.0.1:4567", now) ||
		!w.allow("127.0.0.2:4567", now) ||
		!w.allow("127.0.0.1:1234", now.Add(time.Minute)) {
		t.Fatal("wrong client or window")
	}
}
