package chat_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"testing"

	"github.com/your-team/ai-guard/backend/internal/app"
	"github.com/your-team/ai-guard/backend/internal/chat"
	"github.com/your-team/ai-guard/backend/internal/database"
	"github.com/your-team/ai-guard/backend/internal/domain"
)

type pauseStore struct {
	repo
	job    database.Job
	claims int
}

func (s *pauseStore) Reserve(context.Context, domain.Actor, string, string, []byte) (database.Job, error) {
	return s.job, nil
}

func (s *pauseStore) Finish(_ context.Context, _ domain.Actor, j database.Job, r *domain.Reply, _ string, _ []byte, _ bool) error {
	s.job = j
	s.job.ApprovalID = "approval"
	s.job.ApprovalKind = r.Security.Decision
	return nil
}

func (s *pauseStore) ClaimApproval(context.Context, domain.Actor, database.Job) error {
	s.claims++
	return nil
}

type pausingAgent struct {
	runs, resumes int
	kind          domain.SecurityDecision
}

func (a *pausingAgent) Run(_ context.Context, req domain.AgentRequest) (domain.AgentResponse, error) {
	a.runs++
	status := domain.AgentAwaitingConfirmation
	if a.kind == domain.SecurityDecisionReview {
		status = domain.AgentAwaitingReview
	}
	return domain.AgentResponse{
		Status:   status,
		Security: &domain.SecurityResult{Decision: a.kind, Severity: domain.SeverityMedium},
		Pending: &domain.AgentPause{
			ActionID: "op", ToolName: "send_demo_email",
			Arguments: json.RawMessage(`{"to":"private@example.com"}`), State: []byte("private state"),
		},
	}, nil
}

func (a *pausingAgent) Resume(_ context.Context, req domain.AgentResumeRequest) (domain.AgentResponse, error) {
	a.resumes++
	if req.RunID != "run" || req.ApprovalID != "approval" || req.Pending.ActionID != "op" ||
		string(req.Pending.State) != "private state" || string(req.Pending.Arguments) != `{"to":"private@example.com"}` {
		return domain.AgentResponse{}, errors.New("changed action")
	}
	return domain.AgentResponse{Status: domain.AgentCompleted, Content: "[mock] Hello"}, nil
}

func TestAgentPauseAndResume(t *testing.T) {
	for _, kind := range []domain.SecurityDecision{domain.SecurityDecisionReview, domain.SecurityDecisionRequireConfirmation} {
		db := &pauseStore{job: database.Job{ID: "run"}}
		agent := &pausingAgent{kind: kind}
		cipher, err := chat.NewCheckpointCipher(make([]byte, 32))
		if err != nil {
			t.Fatal(err)
		}
		service := chat.Service{DB: db, Agent: agent, Pipeline: app.Fixture{}, Checkpoints: cipher}
		actor := domain.Actor{User: domain.User{ID: "person", Org: "org", Roles: []string{"USER"}}}
		send := func() (domain.Reply, error) {
			return service.HandleMessage(context.Background(), actor, "session", domain.MessageInput{Content: "Hello"})
		}

		reply, err := send()
		if err != nil || reply.Pending == nil || reply.Security.Decision != kind || len(db.job.ResumeData) == 0 {
			t.Fatal(reply, err)
		}
		public, _ := json.Marshal(reply)
		if bytes.Contains(public, []byte("private")) || bytes.Contains(db.job.ResumeData, []byte("private")) {
			t.Fatal("private state exposed")
		}

		actor.Roles = []string{"ADMIN"}
		if _, err = send(); !errors.Is(err, domain.ErrConflict) {
			t.Fatal("role change accepted", err)
		}
		actor.Roles = []string{"USER"}
		db.job.ResumeData[0] ^= 1
		if _, err = send(); !errors.Is(err, domain.ErrConflict) {
			t.Fatal("tampered state accepted", err)
		}
		db.job.ResumeData[0] ^= 1
		reply, err = send()
		if err != nil || reply.Message == nil || agent.runs != 1 || agent.resumes != 1 || db.claims != 1 {
			t.Fatal("unexpected resume", reply, err)
		}
	}
}

type legacyPipeline struct{}

func (legacyPipeline) Run(context.Context, domain.SecurityInput, []domain.Policy) (domain.Scan, error) {
	return domain.Scan{SecurityResult: domain.SecurityResult{Severity: domain.SeverityLow, Decision: domain.SecurityDecisionAllowWithMasking}}, nil
}

func TestLegacyDecisionCannotReachAgent(t *testing.T) {
	runtime := &pausingAgent{}
	service := chat.Service{DB: &repo{}, Agent: runtime, Pipeline: legacyPipeline{}}
	actor := domain.Actor{User: domain.User{Roles: []string{"USER"}}}
	_, err := service.HandleMessage(context.Background(), actor, "s", domain.MessageInput{Content: "Hello"})
	if !errors.Is(err, chat.ErrScan) || runtime.runs != 0 {
		t.Fatal("unsupported decision accepted", err)
	}
}
