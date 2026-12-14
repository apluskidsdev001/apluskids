-- Legacy contacts share the application database without inventing login accounts,
-- guardian names, consent, birth years, or programme submissions.
CREATE TABLE legacy_contact_imports (
    id UUID PRIMARY KEY,
    source_filename TEXT NOT NULL,
    source_sha256 CHAR(64) NOT NULL UNIQUE,
    sheet_count INTEGER NOT NULL CHECK (sheet_count > 0),
    source_row_count INTEGER NOT NULL CHECK (source_row_count >= 0),
    contact_row_count INTEGER NOT NULL CHECK (contact_row_count >= 0),
    unique_record_count INTEGER NOT NULL CHECK (unique_record_count >= 0),
    duplicate_row_count INTEGER NOT NULL CHECK (duplicate_row_count >= 0),
    summary JSONB NOT NULL,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE imported_contacts (
    id BIGSERIAL PRIMARY KEY,
    public_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    phone_e164 VARCHAR(20) NOT NULL UNIQUE,
    linked_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_imported_contact_phone CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$')
);

CREATE TABLE imported_child_records (
    id BIGSERIAL PRIMARY KEY,
    public_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    source_fingerprint CHAR(64) NOT NULL UNIQUE,
    contact_id BIGINT REFERENCES imported_contacts(id) ON DELETE RESTRICT,
    full_name TEXT,
    birth_date DATE,
    birth_month SMALLINT CHECK (birth_month BETWEEN 1 AND 12),
    birth_day SMALLINT CHECK (birth_day BETWEEN 1 AND 31),
    recorded_age TEXT,
    address TEXT,
    district TEXT,
    raw_phone TEXT,
    issues JSONB NOT NULL DEFAULT '[]'::JSONB,
    linked_child_profile_id BIGINT REFERENCES child_profiles(id) ON DELETE SET NULL,
    linked_guest_participant_id BIGINT REFERENCES kids_champ_guest_participants(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_imported_birthday_pair CHECK ((birth_month IS NULL) = (birth_day IS NULL)),
    CONSTRAINT chk_imported_birthday_calendar CHECK (
        birth_month IS NULL OR birth_day <= EXTRACT(DAY FROM
            (make_date(2000, birth_month, 1) + INTERVAL '1 month - 1 day'))
    ),
    CONSTRAINT chk_imported_full_birth_date CHECK (
        birth_date IS NULL OR (birth_date <= CURRENT_DATE AND birth_month IS NOT NULL
            AND EXTRACT(MONTH FROM birth_date) = birth_month AND EXTRACT(DAY FROM birth_date) = birth_day)
    ),
    CONSTRAINT chk_imported_issues_array CHECK (jsonb_typeof(issues) = 'array')
);

CREATE INDEX idx_imported_child_contact ON imported_child_records(contact_id);
CREATE INDEX idx_imported_child_birthday ON imported_child_records(birth_month, birth_day);
CREATE INDEX idx_imported_child_district ON imported_child_records(district);
CREATE INDEX idx_imported_child_name ON imported_child_records(lower(full_name));

-- Every populated row is retained, including headers, notes and district totals.
-- Repeated contact rows point to one exact-match record; their original cells remain here.
CREATE TABLE legacy_contact_import_rows (
    import_id UUID NOT NULL REFERENCES legacy_contact_imports(id) ON DELETE RESTRICT,
    sheet_name TEXT NOT NULL,
    row_number INTEGER NOT NULL CHECK (row_number > 0),
    row_kind VARCHAR(12) NOT NULL CHECK (row_kind IN ('CONTACT', 'HEADER', 'SUMMARY', 'NOTE')),
    record_id BIGINT REFERENCES imported_child_records(id) ON DELETE RESTRICT,
    cells_sha256 CHAR(64) NOT NULL,
    raw_cells JSONB NOT NULL,
    PRIMARY KEY (import_id, sheet_name, row_number),
    CONSTRAINT chk_legacy_row_record CHECK ((row_kind = 'CONTACT') = (record_id IS NOT NULL))
);

CREATE INDEX idx_legacy_import_row_record ON legacy_contact_import_rows(record_id);
CREATE INDEX idx_legacy_import_row_sheet ON legacy_contact_import_rows(import_id, sheet_name, row_kind);
