CREATE TABLE IF NOT EXISTS challenge_files (
    id           VARCHAR(64) PRIMARY KEY,
    challenge_id VARCHAR(64) NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
    user_id      VARCHAR(64) NOT NULL,
    display_name VARCHAR(128) NOT NULL,
    game         VARCHAR(64) NOT NULL,
    type         VARCHAR(16) NOT NULL CHECK (type IN ('dataset', 'model')),
    config       JSONB NOT NULL DEFAULT '{}'::jsonb,
    key          TEXT NOT NULL,
    timestamp    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_challenge_files_challenge_user_ts
    ON challenge_files (challenge_id, user_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_challenge_files_challenge_user_type_ts
    ON challenge_files (challenge_id, user_id, type, timestamp DESC);
