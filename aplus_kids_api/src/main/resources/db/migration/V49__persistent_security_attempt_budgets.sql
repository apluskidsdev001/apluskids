CREATE TABLE security_attempt_budgets (
    user_public_id UUID NOT NULL,
    purpose VARCHAR(64) NOT NULL,
    attempts INTEGER NOT NULL CHECK (attempts >= 0),
    window_started_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (user_public_id, purpose)
);
