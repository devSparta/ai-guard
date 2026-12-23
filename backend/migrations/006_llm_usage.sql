-- Одна строка на одно обращение к модели. Текста сообщений здесь нет.
CREATE TABLE llm_usage (
    org uuid NOT NULL,
    id uuid DEFAULT gen_random_uuid(),
    actor uuid NOT NULL,
    request_id uuid NOT NULL,
    provider text NOT NULL,
    model text NOT NULL,
    prompt_tokens int NOT NULL CHECK (prompt_tokens >= 0),
    completion_tokens int NOT NULL CHECK (completion_tokens >= 0),
    total_tokens int NOT NULL CHECK (total_tokens >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),

    PRIMARY KEY (org, id),
    FOREIGN KEY (org, actor, request_id) REFERENCES requests
);

CREATE INDEX usage_by_time ON llm_usage (org, created_at DESC);
CREATE INDEX usage_by_request ON llm_usage (org, actor, request_id);
