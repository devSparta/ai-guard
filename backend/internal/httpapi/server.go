package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/your-team/ai-guard/backend/internal/agent"
	"github.com/your-team/ai-guard/backend/internal/auth"
	"github.com/your-team/ai-guard/backend/internal/chat"
	"github.com/your-team/ai-guard/backend/internal/database"
	"github.com/your-team/ai-guard/backend/internal/domain"
	"github.com/your-team/ai-guard/backend/internal/llm"
	"github.com/your-team/ai-guard/backend/internal/toolguard"
)

type Server struct {
	Fixture bool
	DB      database.Store
	Chat    chat.Service
	Tokens  auth.Tokens
	Origin  string
}

type endpoint func(*http.Request, domain.Actor) (any, error)
type problem struct {
	status    int
	code, msg string
}

func (p problem) Error() string { return p.code }

var invalid = problem{400, "VALIDATION_ERROR", "invalid request"}
var denied = problem{401, "UNAUTHORIZED", "invalid credentials or expired session"}
var forbidden = problem{403, "FORBIDDEN", "access denied"}
var missing = problem{404, "NOT_FOUND", "resource not found"}
var tooMany = problem{429, "RATE_LIMITED", "try later"}

func failure(e error) problem {
	var p problem
	var pg *pgconn.PgError

	switch {
	case errors.As(e, &p):
		return p
	case errors.Is(e, domain.ErrDenied):
		return denied
	case errors.Is(e, pgx.ErrNoRows):
		return missing
	case errors.Is(e, domain.ErrExpired):
		return problem{409, "APPROVAL_EXPIRED", "approval expired"}
	case errors.Is(e, domain.ErrConflict) || errors.As(e, &pg) && pg.Code == "23505":
		return problem{409, "CONFLICT", "duplicate or conflicting operation"}
	case errors.Is(e, llm.ErrRateLimited):
		return tooMany
	case errors.Is(e, agent.ErrInvalidState):
		return problem{409, "CONFLICT", "invalid or expired agent state"}
	case errors.Is(e, agent.ErrEmptyAnswer),
		errors.Is(e, agent.ErrStepLimit),
		errors.Is(e, agent.ErrStateTooLarge),
		errors.Is(e, llm.ErrInvalidRequest),
		errors.Is(e, llm.ErrUnavailable):
		return problem{502, "LLM_UNAVAILABLE", "model unavailable"}
	case errors.Is(e, agent.ErrScan), errors.Is(e, toolguard.ErrPolicyUnavailable), errors.Is(e, chat.ErrScan):
		return problem{503, "INTERNAL_ERROR", "security check failed"}
	case errors.Is(e, context.DeadlineExceeded):
		return problem{504, "INTERNAL_ERROR", "processing deadline exceeded"}
	default:
		return problem{500, "DATABASE_ERROR", "operation failed"}
	}
}

type obj = map[string]any

func write(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, p problem) {
	body := obj{
		"code":       p.code,
		"message":    p.msg,
		"request_id": w.Header().Get("X-Request-ID"),
		"details":    obj{},
	}

	write(w, p.status, obj{"error": body})
}

func decode(r *http.Request, v any) bool {
	d := json.NewDecoder(r.Body)
	d.DisallowUnknownFields()
	return d.Decode(v) == nil && d.Decode(new(any)) == io.EOF
}

func valid(id string) bool {
	u, err := uuid.Parse(id)
	return err == nil && len(id) == 36 && u != uuid.Nil
}

func value(s string, n int) bool {
	return strings.TrimSpace(s) != "" && len([]rune(s)) <= n && !strings.ContainsRune(s, 0)
}

type actorKey struct{}

func (s Server) authenticate(r *http.Request, actor *domain.Actor, role string) error {
	token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	if !ok {
		return denied
	}

	loginID, err := s.Tokens.Verify(token)
	if err != nil || !valid(loginID) {
		return denied
	}

	user, err := s.DB.Identity(r.Context(), loginID)
	if errors.Is(err, pgx.ErrNoRows) {
		return denied
	}
	if err != nil {
		return err
	}

	actor.LoginID = loginID
	actor.User = user
	if (role == "admin" && !actor.Admin()) || (role == "analyst" && !actor.Analyst()) {
		return forbidden
	}

	return nil
}

func validPathIDs(r *http.Request) bool {
	names := []string{
		"session_id", "approval_id", "event_id",
		"user_id", "policy_id", "document_id",
	}

	for _, name := range names {
		if id := r.PathValue(name); id != "" && !valid(id) {
			return false
		}
	}

	return true
}

func (s Server) Handler() http.Handler {
	mux := http.NewServeMux()

	calls := make(chan struct{}, 64)

	var window authWindow
	var chats chatWindow
	logins := make(chan struct{}, 4)

	route := func(method, path, role string, status int, f endpoint) {
		mux.HandleFunc(method+" /api/v1"+path, func(w http.ResponseWriter, r *http.Request) {
			a := r.Context().Value(actorKey{}).(domain.Actor)

			if role != "public" {
				if err := s.authenticate(r, &a, role); err != nil {
					fail(w, failure(err))
					return
				}
			} else {
				select {
				case logins <- struct{}{}:
					defer func() { <-logins }()

					if !window.allow(r.RemoteAddr, time.Now()) {
						fail(w, tooMany)
						return
					}

				default:
					fail(w, tooMany)
					return
				}
			}

			if !validPathIDs(r) {
				fail(w, invalid)
				return
			}

			chatAction := path == "/chat/sessions/{session_id}/messages" || path == "/approvals/{approval_id}/resume"
			if method == http.MethodPost && chatAction {
				release, wait := chats.acquire(a, time.Now())
				if release == nil {
					w.Header().Set("Retry-After", wait)
					fail(w, tooMany)
					return
				}
				defer release()
			}

			out, err := f(r, a)
			if err != nil {
				fail(w, failure(err))
				return
			}

			write(w, status, out)
		})
	}

	route("POST", "/auth/login", "public", 200, s.login)
	route("POST", "/auth/refresh", "public", 200, s.refresh)
	route("POST", "/auth/logout", "user", 200, s.logout)
	route("GET", "/me", "user", 200, func(_ *http.Request, a domain.Actor) (any, error) {
		return a.User, nil
	})

	route("GET", "/users", "admin", 200, list(s.DB.Users.List))
	route("POST", "/users", "admin", 201, s.addUser)
	route("PATCH", "/users/{user_id}", "admin", 200, s.editUser)

	route("GET", "/chat/sessions", "user", 200, list(s.DB.Sessions))
	route("POST", "/chat/sessions", "user", 201, s.createSession)
	route("GET", "/chat/sessions/{session_id}/messages", "user", 200, s.history)
	route("POST", "/chat/sessions/{session_id}/messages", "user", 200, s.send)

	route("GET", "/documents", "user", 200, list(s.DB.Documents.List))
	route("POST", "/documents", "user", 201, s.createDocument)
	route("DELETE", "/documents/{document_id}", "user", 200, s.remove)

	route("GET", "/approvals", "user", 200, list(s.DB.Approvals.List))
	route("GET", "/approvals/{approval_id}", "user", 200, s.approval)
	route("POST", "/approvals/{approval_id}/resume", "user", 200, s.resume)
	route("POST", "/approvals/{approval_id}/decision", "user", 200, s.decide)

	route("GET", "/security/events", "analyst", 200, s.securityEvents)
	route("GET", "/security/events/{event_id}", "analyst", 200, s.event)
	route("GET", "/security/stats", "analyst", 200, s.stats)
	route("GET", "/security/stats/{chart}", "analyst", 200, s.stats)
	route("GET", "/usage", "user", 200, s.usage)
	route("GET", "/audit/events", "admin", 200, list(s.DB.Audit.List))
	route("POST", "/simulator/attacks", "analyst", 200, s.simulate)

	route("GET", "/policies", "analyst", 200, s.policies)
	route("POST", "/policies", "admin", 201, s.savePolicy)
	route("PUT", "/policies/{policy_id}", "admin", 200, s.savePolicy)

	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		write(w, 200, obj{"status": "ok"})
	})

	mux.HandleFunc("GET /ready", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), time.Second)
		defer cancel()

		if s.DB.Pool.Ping(ctx) != nil {
			fail(w, problem{503, "DATABASE_ERROR", "database unavailable"})
			return
		}

		write(w, 200, obj{"status": "ok", "fixture": s.Fixture})
	})

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) { fail(w, missing) })
	return s.middleware(mux, calls)
}

func (s Server) middleware(next http.Handler, calls chan struct{}) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		a := domain.Actor{RequestID: uuid.NewString(), TraceID: r.Header.Get("X-Trace-ID")}
		if !valid(a.TraceID) {
			a.TraceID = uuid.NewString()
		}

		h := w.Header()
		h.Set("X-Request-ID", a.RequestID)
		h.Set("X-Trace-ID", a.TraceID)
		h.Set("Cache-Control", "no-store")
		h.Set("X-Content-Type-Options", "nosniff")

		defer func() {
			if recover() != nil {
				log.Printf("request_id=%s internal failure", a.RequestID)
				fail(w, problem{500, "INTERNAL_ERROR", "internal failure"})
			}
		}()

		if s.Origin != "" && r.Header.Get("Origin") == s.Origin {
			h.Set("Vary", "Origin")
			h.Set("Access-Control-Allow-Origin", s.Origin)
			h.Set("Access-Control-Allow-Methods", "GET,POST,PATCH,PUT,DELETE,OPTIONS")
			h.Set("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Trace-ID")
			h.Set("Access-Control-Expose-Headers", "X-Trace-ID,X-Request-ID,Retry-After")

			if r.Method == "OPTIONS" {
				w.WriteHeader(204)
				return
			}
		}

		if strings.HasPrefix(r.URL.Path, "/api/") {
			select {
			case calls <- struct{}{}:
				defer func() { <-calls }()

			default:
				fail(w, tooMany)
				return
			}
		}

		ctx, cancel := context.WithTimeout(r.Context(), 90*time.Second)
		defer cancel()

		r.Body = http.MaxBytesReader(w, r.Body, 512<<10)

		start := time.Now()
		next.ServeHTTP(w, r.WithContext(context.WithValue(ctx, actorKey{}, a)))

		log.Printf(
			"request_id=%s trace_id=%s elapsed_ms=%d",
			a.RequestID, a.TraceID, time.Since(start).Milliseconds(),
		)
	})
}
