-- Additive Super-Admin runtime Email / SMTP configuration.
CREATE TABLE mail_settings (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    host VARCHAR(255) NOT NULL,
    port INTEGER NOT NULL DEFAULT 587 CHECK (port BETWEEN 1 AND 65535),
    username VARCHAR(255) NOT NULL DEFAULT '',
    encrypted_password TEXT,
    from_address VARCHAR(255) NOT NULL,
    starttls_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ssl_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    last_test_status VARCHAR(24),
    last_test_message VARCHAR(300),
    last_tested_at TIMESTAMPTZ,
    updated_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
