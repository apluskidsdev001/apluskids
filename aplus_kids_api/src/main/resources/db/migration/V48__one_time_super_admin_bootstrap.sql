ALTER TABLE users ADD COLUMN bootstrap_pending BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE super_admin_bootstrap (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    initialized_at TIMESTAMPTZ,
    CHECK (initialized_at IS NOT NULL OR user_id IS NULL)
);
INSERT INTO super_admin_bootstrap (id) VALUES (1);
