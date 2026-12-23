package httpapi

import (
	"testing"
	"time"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

func TestChatWindow(t *testing.T) {
	var window chatWindow
	actor := domain.Actor{User: domain.User{Org: "company", ID: "person"}}
	start := time.Now()
	for i := 0; i < userPerMinute; i++ {
		release, _ := window.acquire(actor, start)
		if release == nil {
			t.Fatal("premature limit")
		}
		release()
	}
	if release, wait := window.acquire(actor, start); release != nil || wait != "60" {
		t.Fatal("minute quota")
	}
	other := actor
	other.Org = "other"
	release, _ := window.acquire(other, start)
	if release == nil {
		t.Fatal("shared tenant limits")
	}
	release()

	for i := 0; i < userConcurrent; i++ {
		release, _ := window.acquire(actor, start.Add(time.Minute))
		if release == nil {
			t.Fatal("window not reset")
		}
		defer release()
	}
	if release, wait := window.acquire(actor, start.Add(2*time.Minute)); release != nil || wait != "1" {
		t.Fatal("active request limit lost after window reset")
	}
}
