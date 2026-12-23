package agent

import (
	"context"
	"errors"
	"testing"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

type fakePipeline struct {
	scan domain.Scan
	err  error
	got  domain.SecurityInput
	pol  []domain.Policy
}

func (p *fakePipeline) Run(_ context.Context, in domain.SecurityInput, pol []domain.Policy) (domain.Scan, error) {
	p.got, p.pol = in, pol
	return p.scan, p.err
}

func TestPipelineScanner(t *testing.T) {
	ok := domain.Scan{SecurityResult: domain.SecurityResult{RiskScore: 10, Severity: domain.SeverityLow, Decision: domain.SecurityDecisionAllow}}
	p := &fakePipeline{scan: ok}
	s := PipelineScanner{Pipeline: p, Policies: func(context.Context, string) ([]domain.Policy, error) {
		return []domain.Policy{{ID: "p1", Enabled: true}}, nil
	}}
	ac := agentCtx()
	if _, err := s.Scan(context.Background(), ac, ScanRequest{Source: domain.SourceToolResult, Reference: "document:1", Text: "text"}); err != nil {
		t.Fatal(err)
	}
	if p.got.SourceType != domain.SourceToolResult || p.got.UserID != "user-1" || p.got.Metadata["reference"] != "document:1" ||
		p.got.Metadata["run_id"] != "job-1" || len(p.pol) != 1 {
		t.Fatalf("pipeline input: %+v %+v", p.got, p.pol)
	}
	if _, ok := p.got.Metadata["approved"]; ok {
		t.Fatal("text marked as approved without approval")
	}
	if _, err := s.Scan(context.Background(), ac, ScanRequest{Source: domain.SourceToolResult, Text: "text", Approved: true}); err != nil ||
		p.got.Metadata["approved"] != "true" {
		t.Fatalf("approval is not passed to the pipeline: %+v %v", p.got.Metadata, err)
	}

	bad := []domain.Scan{
		{SecurityResult: domain.SecurityResult{RiskScore: 101, Severity: domain.SeverityLow, Decision: domain.SecurityDecisionAllow}},
		{SecurityResult: domain.SecurityResult{Severity: "WEIRD", Decision: domain.SecurityDecisionAllow}},
		{SecurityResult: domain.SecurityResult{Severity: domain.SeverityLow, Decision: "MAYBE"}},
		{SecurityResult: domain.SecurityResult{Severity: domain.SeverityLow, Decision: "ALLOW_WITH_MASKING"}},
	}
	for _, b := range bad {
		if _, err := (PipelineScanner{Pipeline: &fakePipeline{scan: b}}).Scan(context.Background(), ac, ScanRequest{Source: domain.SourceToolResult, Text: "x"}); !errors.Is(err, ErrScan) {
			t.Errorf("%+v accepted", b.SecurityResult)
		}
	}
	if _, err := (PipelineScanner{Pipeline: &fakePipeline{err: errors.New("down")}}).Scan(context.Background(), ac, ScanRequest{Source: domain.SourceToolResult, Text: "x"}); !errors.Is(err, ErrScan) {
		t.Error("pipeline error must be ErrScan")
	}
	failing := PipelineScanner{Pipeline: p, Policies: func(context.Context, string) ([]domain.Policy, error) { return nil, errors.New("db") }}
	if _, err := failing.Scan(context.Background(), ac, ScanRequest{Source: domain.SourceToolResult, Text: "x"}); !errors.Is(err, ErrScan) {
		t.Error("policy load error must be ErrScan")
	}
}
