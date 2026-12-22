package httpapi

import (
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/events"
)

func dateRange(q url.Values) (time.Time, time.Time, error) {
	var from, to time.Time
	for name, target := range map[string]*time.Time{"from": &from, "to": &to} {
		if !q.Has(name) {
			continue
		}
		date, err := time.Parse(time.RFC3339, q.Get(name))
		if err != nil || date.Year() < 1 || date.Year() > 9999 {
			return from, to, invalid
		}
		*target = date.UTC()
	}
	if !from.IsZero() && !to.IsZero() && !from.Before(to) {
		return from, to, invalid
	}
	return from, to, nil
}

func eventFilter(r *http.Request) (events.Filter, error) {
	q := r.URL.Query()
	f := events.Filter{
		Decision: q.Get("decision"), Severity: q.Get("severity"), Category: q.Get("category"),
		Source: q.Get("source_type"), UserID: q.Get("user_id"), RequestID: q.Get("request_id"),
		Search: strings.TrimSpace(q.Get("search")), Sort: q.Get("sort"),
	}
	var err error
	f.From, f.To, err = dateRange(q)
	if err != nil {
		return f, err
	}

	if f.Decision != "" && !domain.SecurityDecision(f.Decision).Valid() ||
		f.Category != "" && !domain.ThreatCategory(f.Category).Valid() ||
		f.UserID != "" && !valid(f.UserID) || f.RequestID != "" && !valid(f.RequestID) ||
		f.Search != "" && !value(f.Search, 128) {
		return f, invalid
	}
	switch f.Severity {
	case "", "LOW", "MEDIUM", "HIGH", "CRITICAL":
	default:
		return f, invalid
	}
	switch domain.SecuritySourceType(f.Source) {
	case "", domain.SourceUserInput, domain.SourceRetrievedDocument, domain.SourceToolResult,
		domain.SourceLLMOutput, domain.SourceExternalContent:
	default:
		return f, invalid
	}
	switch f.Sort {
	case "", "newest", "oldest", "risk-desc", "risk-asc":
	default:
		return f, invalid
	}
	for key, target := range map[string]**int{"risk_min": &f.MinRisk, "risk_max": &f.MaxRisk} {
		if !q.Has(key) {
			continue
		}
		n, err := strconv.Atoi(q.Get(key))
		if err != nil || n < 0 || n > 100 {
			return f, invalid
		}
		*target = &n
	}
	if f.MinRisk != nil && f.MaxRisk != nil && *f.MinRisk > *f.MaxRisk {
		return f, invalid
	}
	return f, nil
}

func (s Server) stats(r *http.Request, a domain.Actor) (any, error) {
	q := r.URL.Query()
	chart := r.PathValue("chart")
	scope := q.Get("scope")
	if scope != "" && scope != "events" && scope != "requests" {
		return nil, invalid
	}
	from, to, err := dateRange(q)
	if err != nil {
		return nil, err
	}

	m := events.Metrics{From: from, To: to, Scope: scope, Bucket: q.Get("bucket")}
	switch chart {
	case "activity":
		if m.Bucket == "" {
			m.Bucket = "day"
		}
		if m.Bucket != "hour" && m.Bucket != "day" {
			return nil, invalid
		}
		if m.To.IsZero() {
			m.To = time.Now().UTC()
		}
		if m.From.IsZero() {
			m.From = m.To.Truncate(24*time.Hour).AddDate(0, 0, -6)
		}
		duration := m.To.Sub(m.From)
		if duration <= 0 || duration > 366*24*time.Hour || m.Bucket == "hour" && duration > 31*24*time.Hour {
			return nil, invalid
		}
	case "", "severity", "decisions":
	case "categories":
		if scope == "requests" {
			return nil, invalid
		}
	default:
		return nil, missing
	}
	return s.DB.Events.Stats(r.Context(), a.Org, chart, m)
}
