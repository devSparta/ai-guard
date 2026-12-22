ALTER TABLE approvals
    ADD COLUMN resume_data bytea,
    ADD COLUMN tool_name text,
    ADD COLUMN action_id text,
    ADD CONSTRAINT action_pair CHECK ((tool_name IS NULL) = (action_id IS NULL));

CREATE FUNCTION api_security(s jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT CASE WHEN s->>'decision' = 'ALLOW_WITH_MASKING'
        THEN s || jsonb_build_object(
            'decision', 'ALLOW',
            'reason_codes', COALESCE(s->'reason_codes', '[]'::jsonb) || '["LEGACY_MASKED"]'::jsonb)
        ELSE s END
$$;

CREATE FUNCTION api_reply(r jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT jsonb_set(r, '{security}', api_security(r->'security'))
$$;
