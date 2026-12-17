CREATE TABLE organizations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9_-]{0,62}$')
);

CREATE TABLE users (
    org uuid NOT NULL REFERENCES organizations,
    id uuid DEFAULT gen_random_uuid(),
    email text NOT NULL,
    password_hash text NOT NULL,
    role text NOT NULL CHECK (role IN ('USER', 'SECURITY_ANALYST', 'ADMIN')),
    active boolean NOT NULL DEFAULT true,

    PRIMARY KEY (org, id),
    UNIQUE (org, email)
);

CREATE TABLE logins (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org uuid NOT NULL,
    actor uuid NOT NULL,
    token_hash bytea UNIQUE NOT NULL,
    expires timestamptz NOT NULL,
    FOREIGN KEY (org, actor) REFERENCES users
);

CREATE INDEX logins_expiry ON logins (expires);

CREATE TABLE sessions (
    org uuid NOT NULL,
    actor uuid NOT NULL,
    id uuid DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),

    PRIMARY KEY (org, actor, id),
    FOREIGN KEY (org, actor) REFERENCES users
);

CREATE TABLE documents (
    org uuid NOT NULL,
    actor uuid NOT NULL,
    id uuid DEFAULT gen_random_uuid(),
    name text NOT NULL,
    content text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),

    PRIMARY KEY (org, actor, id),
    FOREIGN KEY (org, actor) REFERENCES users
);

CREATE TABLE requests (
    org uuid NOT NULL,
    actor uuid NOT NULL,
    session_id uuid NOT NULL,
    client_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    digest bytea NOT NULL,
    lease uuid,
    until_at timestamptz,
    result jsonb,
    prompt text,
    created_at timestamptz NOT NULL DEFAULT now(),

    PRIMARY KEY (org, actor, id),
    UNIQUE (org, actor, session_id, client_id),
    FOREIGN KEY (org, actor, session_id) REFERENCES sessions
);

CREATE INDEX history ON requests (org, actor, session_id, created_at DESC);

CREATE TABLE approvals (
    org uuid NOT NULL,
    actor uuid NOT NULL,
    id uuid DEFAULT gen_random_uuid(),
    request_id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('REVIEW', 'REQUIRE_CONFIRMATION')),
    fingerprint bytea NOT NULL,
    status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'USED')),
    reason_codes text[] NOT NULL,
    expires timestamptz NOT NULL DEFAULT now() + interval '15 minutes',

    PRIMARY KEY (org, id),
    FOREIGN KEY (org, actor, request_id) REFERENCES requests
);

CREATE INDEX approvals_queue ON approvals (org, status, expires);

CREATE TABLE policies (
    org uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    version int NOT NULL DEFAULT 1,
    category text NOT NULL,
    decision text NOT NULL CHECK (decision IN ('BLOCK', 'REVIEW', 'REQUIRE_CONFIRMATION')),
    enabled boolean NOT NULL,
    actor uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),

    PRIMARY KEY (org, id, version),
    FOREIGN KEY (org, actor) REFERENCES users
);

CREATE TABLE security_events (
    org uuid NOT NULL,
    id uuid DEFAULT gen_random_uuid(),
    actor uuid NOT NULL,
    request_id uuid NOT NULL,
    trace_id uuid NOT NULL,
    source text NOT NULL,
    security jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),

    PRIMARY KEY (org, id),
    FOREIGN KEY (org, actor) REFERENCES users
);

CREATE INDEX security_by_time ON security_events (org, created_at DESC);

CREATE TABLE audit_events (
    org uuid NOT NULL,
    id uuid DEFAULT gen_random_uuid(),
    actor uuid NOT NULL,
    request_id uuid NOT NULL,
    trace_id uuid NOT NULL,
    action text NOT NULL,
    target uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),

    PRIMARY KEY (org, id),
    FOREIGN KEY (org, actor) REFERENCES users
);

CREATE INDEX audit_by_time ON audit_events (org, created_at DESC);
