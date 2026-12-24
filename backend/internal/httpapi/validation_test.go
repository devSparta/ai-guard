package httpapi

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

func TestMessageContent(t *testing.T) {
	for _, tc := range []struct {
		name  string
		text  string
		valid bool
	}{
		{"ordinary", "Привет", true},
		{"empty", "", false},
		{"whitespace", " \t\n\u00a0", false},
		{"embedded null", "a\x00b", false},
		{"at limit", strings.Repeat("я", 16000), true},
		{"above limit", strings.Repeat("я", 16001), false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := value(tc.text, 16000); got != tc.valid {
				t.Fatalf("valid = %t, want %t", got, tc.valid)
			}
		})
	}
}

func TestRejectInvalidPolicy(t *testing.T) {
	for _, tc := range []struct{ name, body string }{
		{"missing enabled", `{"category":"PII_LEAK","decision":"BLOCK"}`},
		{"null enabled", `{"category":"PII_LEAK","decision":"BLOCK","enabled":null}`},
		{"string enabled", `{"category":"PII_LEAK","decision":"BLOCK","enabled":"false"}`},
		{"invalid category", `{"category":"UNKNOWN","decision":"BLOCK","enabled":true}`},
		{"invalid decision", `{"category":"PII_LEAK","decision":"ALLOW","enabled":true}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest("POST", "/api/v1/policies", strings.NewReader(tc.body))
			_, err := (Server{}).savePolicy(req, domain.Actor{})
			if err != invalid {
				t.Fatalf("got %v, want VALIDATION_ERROR", err)
			}
		})
	}
}
