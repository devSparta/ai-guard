ALTER TABLE approvals
    ADD COLUMN input_data bytea,
    ADD COLUMN risk_score smallint CHECK (risk_score BETWEEN 0 AND 100),
    ADD COLUMN severity text,
    ADD COLUMN source_type text;

CREATE INDEX approvals_cleanup ON approvals (expires)
    WHERE input_data IS NOT NULL OR resume_data IS NOT NULL;
