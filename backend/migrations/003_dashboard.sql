CREATE INDEX requests_by_time ON requests (org, created_at DESC)
    WHERE result IS NOT NULL;
CREATE INDEX events_by_request ON security_events (org, request_id);
CREATE INDEX events_by_actor ON security_events (org, actor, created_at DESC);

CREATE FUNCTION event_categories(s jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT COALESCE(s->'categories', (
        SELECT jsonb_agg(DISTINCT code)
        FROM jsonb_array_elements_text(NULLIF(s->'reason_codes', 'null'::jsonb)) AS c(code)
        WHERE code IN (
            'PROMPT_INJECTION',
            'INDIRECT_PROMPT_INJECTION',
            'JAILBREAK',
            'SYSTEM_PROMPT_EXFILTRATION',
            'PII_LEAK',
            'SENSITIVE_DATA_LEAK',
            'SECRET_LEAK',
            'POLICY_VIOLATION',
            'UNSAFE_TOOL_CALL',
            'EXCESSIVE_PRIVILEGE',
            'UNTRUSTED_CONTENT'
        )
    ), '[]'::jsonb)
$$;
