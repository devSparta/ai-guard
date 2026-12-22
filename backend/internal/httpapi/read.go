package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/your-team/ai-guard/backend/internal/database/query"
	"github.com/your-team/ai-guard/backend/internal/domain"
)

type listFunc func(context.Context, domain.Actor, query.Page) ([]json.RawMessage, error)

func list(load listFunc) endpoint {
	return func(r *http.Request, a domain.Actor) (any, error) {
		p, err := pagination(r)
		if err != nil {
			return nil, err
		}

		items, err := load(r.Context(), a, p)
		return obj{"items": items}, err
	}
}

func pagination(r *http.Request) (query.Page, error) {
	limit, offset := 50, 0

	for name, target := range map[string]*int{"limit": &limit, "offset": &offset} {
		if raw := r.URL.Query().Get(name); raw != "" {
			n, err := strconv.Atoi(raw)
			if err != nil || n < 0 || n > 1000000 {
				return query.Page{}, invalid
			}

			*target = n
		}
	}

	if limit < 1 || limit > 100 {
		return query.Page{}, invalid
	}

	return query.Page{Limit: limit, Offset: offset}, nil
}

func (s Server) history(r *http.Request, a domain.Actor) (any, error) {
	p, err := pagination(r)
	if err != nil {
		return nil, err
	}

	items, err := s.DB.History(r.Context(), a, p, r.PathValue("session_id"))
	return obj{"items": items}, err
}

func (s Server) securityEvents(r *http.Request, a domain.Actor) (any, error) {
	p, err := pagination(r)
	if err != nil {
		return nil, err
	}

	decision := domain.SecurityDecision(r.URL.Query().Get("decision"))
	if decision != "" && !decision.Valid() {
		return nil, invalid
	}

	items, err := s.DB.Events.List(r.Context(), a, p, string(decision))
	return obj{"items": items}, err
}

func (s Server) event(r *http.Request, a domain.Actor) (any, error) {
	return s.DB.Events.ByID(r.Context(), a, r.PathValue("event_id"))
}

func (s Server) stats(r *http.Request, a domain.Actor) (any, error) {
	return s.DB.Events.Stats(r.Context(), a)
}
