package llm

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestHTTPProvider_Success(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/generate" || r.Header.Get("X-Service-Token") != "tok" || r.Header.Get("X-Request-ID") != "rid-1" {
			t.Errorf("unexpected request: %s token=%q rid=%q", r.URL.Path, r.Header.Get("X-Service-Token"), r.Header.Get("X-Request-ID"))
		}
		var req GenerateRequest
		_ = json.NewDecoder(r.Body).Decode(&req)
		if req.Tools[0].Name != "search_documents" {
			t.Errorf("tools not forwarded")
		}
		_ = json.NewEncoder(w).Encode(GenerateResponse{
			FinishReason: "tool_calls", Model: "m", Provider: "openai",
			ToolCalls: []ToolCall{{ID: "c1", Name: "search_documents", Arguments: map[string]any{"q": "x"}}},
			Usage:     Usage{TotalTokens: 7},
		})
	}))
	defer srv.Close()

	p := NewHTTPProvider(HTTPConfig{BaseURL: srv.URL + "/", Token: "tok"})
	resp, err := p.Generate(context.Background(), GenerateRequest{
		RequestID: "rid-1",
		Messages:  []Message{{Role: RoleUser, Content: "find"}},
		Tools:     []ToolSpec{{Name: "search_documents"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !resp.HasToolCalls() || resp.ToolCalls[0].Name != "search_documents" || resp.Usage.TotalTokens != 7 {
		t.Fatalf("bad response: %+v", resp)
	}
}

func TestHTTPProvider_ErrorMapping(t *testing.T) {
	cases := []struct {
		status int
		body   string
		want   error
		code   string
	}{
		{429, `{"error":{"code":"RATE_LIMITED","message":"slow","details":{"retryable":true}}}`, ErrRateLimited, CodeRateLimited},
		{502, `{"error":{"code":"LLM_UNAVAILABLE","message":"down"}}`, ErrUnavailable, CodeLLMUnavailable},
		{422, `{"error":{"code":"VALIDATION_ERROR","message":"bad"}}`, ErrInvalidRequest, CodeValidationError},
		{500, `not json`, ErrUnavailable, CodeLLMUnavailable},
	}
	for _, tc := range cases {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(tc.status)
			_, _ = w.Write([]byte(tc.body))
		}))
		_, err := NewHTTPProvider(HTTPConfig{BaseURL: srv.URL}).Generate(context.Background(),
			GenerateRequest{Messages: []Message{{Role: RoleUser, Content: "x"}}})
		srv.Close()

		var le *Error
		if !errors.Is(err, tc.want) || !errors.As(err, &le) || le.Code != tc.code {
			t.Errorf("status %d: got %v", tc.status, err)
		}
	}
}

func TestHTTPProvider_Timeout(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(200 * time.Millisecond)
	}))
	defer srv.Close()

	_, err := NewHTTPProvider(HTTPConfig{BaseURL: srv.URL, Timeout: 50 * time.Millisecond}).
		Generate(context.Background(), GenerateRequest{Messages: []Message{{Role: RoleUser, Content: "x"}}})
	if !errors.Is(err, ErrUnavailable) {
		t.Fatalf("want ErrUnavailable, got %v", err)
	}
}

func TestHTTPProvider_EmptyMessages(t *testing.T) {
	_, err := NewHTTPProvider(HTTPConfig{BaseURL: "http://unused"}).Generate(context.Background(), GenerateRequest{})
	if !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("want ErrInvalidRequest, got %v", err)
	}
}

func TestMockProvider(t *testing.T) {
	var p LLMProvider = NewMockProvider()
	ctx := context.Background()

	r, _ := p.Generate(ctx, GenerateRequest{Messages: []Message{{Role: RoleUser, Content: "hi"}}})
	if r.Content != "[mock] hi" {
		t.Errorf("echo: %q", r.Content)
	}

	r, _ = p.Generate(ctx, GenerateRequest{
		Messages: []Message{{Role: RoleUser, Content: "please call_tool:delete_file now"}},
		Tools:    []ToolSpec{{Name: "delete_file"}},
	})
	if !r.HasToolCalls() || r.ToolCalls[0].Name != "delete_file" {
		t.Errorf("tool call: %+v", r)
	}
}

func TestNewFromEnv(t *testing.T) {
	t.Setenv("LLM_PROVIDER", "http")
	t.Setenv("LLM_SERVICE_URL", "")
	if _, err := NewFromEnv(); err == nil {
		t.Error("expected error without LLM_SERVICE_URL")
	}
	t.Setenv("LLM_SERVICE_URL", "http://llm-service:8090")
	p, err := NewFromEnv()
	if err != nil || p.Name() != "llm-service" {
		t.Errorf("got %v %v", p, err)
	}
	t.Setenv("LLM_PROVIDER", "mock")
	if p, _ := NewFromEnv(); p.Name() != "mock" {
		t.Error("want mock")
	}
}
