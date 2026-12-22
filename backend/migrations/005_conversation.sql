ALTER TABLE requests ADD COLUMN history_scope bytea;
CREATE INDEX conversation_history ON requests (org,actor,session_id,created_at DESC,id DESC)
    WHERE history_scope IS NOT NULL;
