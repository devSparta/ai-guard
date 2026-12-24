package httpapi

import (
	"net/http"

	"github.com/google/uuid"

	"github.com/your-team/ai-guard/backend/internal/auth"
	"github.com/your-team/ai-guard/backend/internal/domain"
)

func (s Server) tokens(r *http.Request, id, refresh string, err error) (any, error) {
	if err != nil {
		return nil, err
	}

	user, err := s.DB.Identity(r.Context(), id)
	if err != nil {
		return nil, err
	}

	token, err := s.Tokens.Sign(id)
	return obj{"user": user, "access_token": token, "refresh_token": refresh}, err
}

func (s Server) login(r *http.Request, a domain.Actor) (any, error) {
	var in struct{ Email, Password, Organization string }
	if !decode(r, &in) || !value(in.Email, 254) || len(in.Password) > 72 || in.Password == "" {
		return nil, invalid
	}

	if in.Organization == "" {
		in.Organization = "default"
	}

	next := auth.Refresh()
	id, err := s.DB.Login(
		r.Context(), a, in.Organization, in.Email, in.Password, next, s.Tokens.Refresh,
	)
	return s.tokens(r, id, next, err)
}

func (s Server) refresh(r *http.Request, a domain.Actor) (any, error) {
	var in struct {
		Token string `json:"refresh_token"`
	}

	if !decode(r, &in) || in.Token == "" {
		return nil, invalid
	}

	next := auth.Refresh()
	id, err := s.DB.Rotate(r.Context(), a, in.Token, next)
	return s.tokens(r, id, next, err)
}

func (s Server) logout(r *http.Request, a domain.Actor) (any, error) {
	err := s.DB.Logout(r.Context(), a)
	return obj{"ok": true}, err
}

func (s Server) addUser(r *http.Request, a domain.Actor) (any, error) {
	var in struct{ Email, Password, Role string }
	if !decode(r, &in) {
		return nil, invalid
	}

	in.Email = auth.Email(in.Email)
	hash, err := auth.Password(in.Email, in.Password, in.Role)
	if err != nil {
		return nil, invalid
	}

	id := uuid.NewString()
	err = s.DB.Users.Create(r.Context(), a, id, in.Email, hash, in.Role)
	return domain.User{ID: id, Email: in.Email, Roles: []string{in.Role}, Active: true}, err
}

func (s Server) editUser(r *http.Request, a domain.Actor) (any, error) {
	var in struct {
		Role   string
		Active *bool
	}

	id := r.PathValue("user_id")
	if !decode(r, &in) || in.Active == nil || id == a.ID || !auth.ValidRole(in.Role) {
		return nil, invalid
	}

	u, err := s.DB.Users.Update(r.Context(), a, id, in.Role, *in.Active)
	return u, err
}

func (s Server) createDocument(r *http.Request, a domain.Actor) (any, error) {
	id := uuid.NewString()

	var in struct{ Name, Content string }
	if !decode(r, &in) || !value(in.Name, 200) || !value(in.Content, 32000) {
		return nil, invalid
	}

	err := s.DB.Documents.Create(r.Context(), a, id, in.Name, in.Content)
	return obj{"id": id}, err
}

func (s Server) createSession(r *http.Request, a domain.Actor) (any, error) {
	id := uuid.NewString()
	err := s.DB.CreateSession(r.Context(), a, id)
	return obj{"id": id}, err
}

func (s Server) remove(r *http.Request, a domain.Actor) (any, error) {
	id := r.PathValue("document_id")
	err := s.DB.Documents.Remove(r.Context(), a, id)
	return obj{"ok": true}, err
}

func (s Server) send(r *http.Request, a domain.Actor) (any, error) {
	var in domain.MessageInput
	if !decode(r, &in) || !value(in.Content, 16000) || !valid(in.ClientID) || len(in.Documents) > 5 {
		return nil, invalid
	}

	for _, id := range in.Documents {
		if !valid(id) {
			return nil, invalid
		}
	}

	return s.Chat.HandleMessage(r.Context(), a, r.PathValue("session_id"), in)
}

func (s Server) decide(r *http.Request, a domain.Actor) (any, error) {
	var in struct{ Decision string }
	if !decode(r, &in) || (in.Decision != "APPROVED" && in.Decision != "REJECTED") {
		return nil, invalid
	}

	err := s.DB.Approvals.Decide(r.Context(), a, r.PathValue("approval_id"), in.Decision)
	return obj{"ok": true}, err
}

func (s Server) simulate(r *http.Request, a domain.Actor) (any, error) {
	var in struct {
		Content string
		Source  domain.SecuritySourceType `json:"source_type"`
	}

	if !decode(r, &in) || !value(in.Content, 16000) {
		return nil, invalid
	}

	switch in.Source {
	case domain.SourceUserInput, domain.SourceRetrievedDocument, domain.SourceLLMOutput,
		domain.SourceToolResult, domain.SourceExternalContent:
	default:
		return nil, invalid
	}

	return s.Chat.Simulate(r.Context(), a, in.Content, in.Source)
}

func (s Server) policies(r *http.Request, a domain.Actor) (any, error) {
	items, err := s.DB.Policies(r.Context(), a.Org)
	if items == nil {
		items = []domain.Policy{}
	}

	return obj{"items": items}, err
}

type policyInput struct {
	Category domain.ThreatCategory   `json:"category"`
	Decision domain.SecurityDecision `json:"decision"`
	Enabled  *bool                   `json:"enabled"`
	Version  int                     `json:"version"`
}

func (s Server) savePolicy(r *http.Request, a domain.Actor) (any, error) {
	var in policyInput
	if !decode(r, &in) || in.Enabled == nil {
		return nil, invalid
	}

	p := domain.Policy{
		Category: in.Category,
		Decision: in.Decision,
		Enabled:  *in.Enabled,
		Version:  in.Version,
	}

	switch p.Category {
	case domain.ThreatPIILeak, domain.ThreatPromptInjection, domain.ThreatIndirectPromptInjection,
		domain.ThreatSecretLeak:
	default:
		return nil, invalid
	}

	switch p.Decision {
	case domain.SecurityDecisionBlock, domain.SecurityDecisionRequireConfirmation,
		domain.SecurityDecisionReview:
	default:
		return nil, invalid
	}

	p.ID = r.PathValue("policy_id")
	if p.ID == "" {
		if p.Version != 0 {
			return nil, invalid
		}

		p.ID = uuid.NewString()
	} else if p.Version < 1 {
		return nil, invalid
	}

	err := s.DB.SavePolicy(r.Context(), a, p)
	p.Version++
	return p, err
}

func (s Server) approval(r *http.Request, a domain.Actor) (any, error) {
	d, err := s.DB.Approvals.Get(r.Context(), a, r.PathValue("approval_id"))
	if err != nil {
		return nil, err
	}
	if err = s.Chat.Preview(r.Context(), a, &d); err != nil {
		return nil, err
	}
	return d, nil
}

func (s Server) resume(r *http.Request, a domain.Actor) (any, error) {
	d, err := s.DB.Approvals.Get(r.Context(), a, r.PathValue("approval_id"))
	if err != nil {
		return nil, err
	}
	if d.Actor != a.ID {
		return nil, forbidden
	}
	return s.Chat.Resume(r.Context(), a, d)
}
