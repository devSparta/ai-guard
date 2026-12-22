package approvals

import (
	"context"
	"time"

	"github.com/your-team/ai-guard/backend/internal/domain"
)

type Details struct {
	ID        string                  `json:"id"`
	Actor     string                  `json:"user_id"`
	Request   string                  `json:"request_id"`
	Session   string                  `json:"session_id"`
	Client    string                  `json:"client_message_id"`
	Kind      domain.SecurityDecision `json:"kind"`
	Status    string                  `json:"status"`
	Expires   time.Time               `json:"expires_at"`
	Tool      *string                 `json:"tool_name"`
	Action    *string                 `json:"action_id"`
	Risk      *int                    `json:"risk_score"`
	Severity  *string                 `json:"severity"`
	Source    *string                 `json:"source_type"`
	Reasons   []string                `json:"reason_codes"`
	CanResume bool                    `json:"can_resume"`
	Preview   *EmailPreview           `json:"preview,omitempty"`
	Input     []byte                  `json:"-"`
}

type EmailPreview struct {
	To      string `json:"to"`
	Subject string `json:"subject"`
}

func (s Store) Get(ctx context.Context, a domain.Actor, id string) (Details, error) {
	var d Details
	err := s.Pool.QueryRow(ctx, `
        SELECT ap.id,ap.actor,ap.request_id,r.session_id,r.client_id,ap.kind,
            CASE WHEN ap.status IN ('PENDING','APPROVED') AND ap.expires<=now()
                 THEN 'EXPIRED' ELSE ap.status END,
            ap.expires,ap.tool_name,ap.action_id,ap.risk_score,ap.severity,
            ap.source_type,ap.reason_codes,
            CASE WHEN ap.actor=$2 AND ap.expires>now() AND ap.status IN ('PENDING','APPROVED')
                AND r.result #>> '{pending_approval,id}' = ap.id::text THEN ap.input_data END
        FROM approvals ap JOIN requests r
          ON (ap.org,ap.actor,ap.request_id)=(r.org,r.actor,r.id)
        WHERE ap.org=$1 AND ap.id=$3 AND (ap.actor=$2 OR ($4 AND ap.kind='REVIEW'))
    `, a.Org, a.ID, id, a.Analyst()).Scan(
		&d.ID, &d.Actor, &d.Request, &d.Session, &d.Client, &d.Kind, &d.Status, &d.Expires,
		&d.Tool, &d.Action, &d.Risk, &d.Severity, &d.Source, &d.Reasons, &d.Input,
	)
	d.CanResume = d.Status == "APPROVED" && len(d.Input) > 0
	return d, err
}

func (s Store) PurgeExpired(ctx context.Context) error {
	_, err := s.Pool.Exec(ctx, `
        UPDATE approvals SET input_data=NULL,resume_data=NULL
        WHERE expires<=now() AND (input_data IS NOT NULL OR resume_data IS NOT NULL)
    `)
	return err
}
