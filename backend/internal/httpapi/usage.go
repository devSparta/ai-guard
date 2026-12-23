package httpapi

import (
	"net/http"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/usage"
)

// usage — расход токенов: свой для любого пользователя, всей организации — для аналитика и администратора.
func (s Server) usage(r *http.Request, a domain.Actor) (any, error) {
	q := r.URL.Query()
	from, to, err := dateRange(q)
	if err != nil {
		return nil, err
	}

	f := usage.Filter{Actor: a.ID, Request: q.Get("request_id"), From: from, To: to, GroupBy: q.Get("group_by")}
	switch q.Get("scope") {
	case "", "own":
	case "organization":
		if !a.Analyst() {
			return nil, forbidden
		}
		f.Actor = ""
	default:
		return nil, invalid
	}
	switch f.GroupBy {
	case "", "day", "model", "user":
	default:
		return nil, invalid
	}
	if f.Request != "" && !valid(f.Request) {
		return nil, invalid
	}
	return s.DB.Usage.Report(r.Context(), a.Org, f)
}
