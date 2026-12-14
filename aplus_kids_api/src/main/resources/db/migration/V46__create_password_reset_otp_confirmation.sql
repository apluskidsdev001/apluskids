ALTER TABLE password_reset_tokens
    ADD COLUMN reset_method VARCHAR(16) NOT NULL DEFAULT 'LINK',
    ADD COLUMN verified_at TIMESTAMPTZ,
    ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0;

ALTER TABLE password_reset_tokens
    ADD CONSTRAINT chk_password_reset_method
    CHECK (reset_method IN ('LINK', 'OTP')),
    ADD CONSTRAINT chk_password_reset_failed_attempts
    CHECK (failed_attempts BETWEEN 0 AND 5);

CREATE INDEX idx_password_reset_user_method_issued
    ON password_reset_tokens(user_id, reset_method, issued_at DESC);
