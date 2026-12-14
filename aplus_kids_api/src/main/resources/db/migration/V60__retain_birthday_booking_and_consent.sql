ALTER TABLE birthday_requests ADD COLUMN requested_for DATE;
ALTER TABLE birthday_requests ADD COLUMN consent_accepted_at TIMESTAMPTZ NOT NULL DEFAULT now();
COMMENT ON COLUMN birthday_requests.requested_for IS 'Requested celebration/booking date. Never a birth year.';
