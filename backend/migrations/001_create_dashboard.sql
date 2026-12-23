CREATE TABLE IF NOT EXISTS dashboard (
    id           VARCHAR(64) PRIMARY KEY,
    user_id      VARCHAR(64) NOT NULL,
    display_name VARCHAR(128) NOT NULL,
    list         BOOLEAN NOT NULL DEFAULT TRUE,
    game         VARCHAR(64) NOT NULL,
    type         VARCHAR(16) NOT NULL CHECK (type IN ('dataset', 'model')),
    config       JSONB NOT NULL DEFAULT '{}'::jsonb,
    key          TEXT NOT NULL,
    timestamp    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dashboard_user_list_ts
    ON dashboard (user_id, list, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_dashboard_user_type_list_ts
    ON dashboard (user_id, type, list, timestamp DESC);
