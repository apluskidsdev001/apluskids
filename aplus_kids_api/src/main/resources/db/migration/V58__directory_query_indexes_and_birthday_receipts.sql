ALTER TABLE birthday_requests ADD COLUMN payload_sha256 VARCHAR(64) NOT NULL DEFAULT '';
CREATE INDEX directory_people_duplicate_key ON directory_people(lower(trim(full_name)),birth_month,birth_day) WHERE state='ACTIVE';
CREATE INDEX directory_people_original_district ON directory_people(lower(trim(original_district)));
CREATE INDEX directory_selection_expiry ON directory_selections(expires_at);
CREATE INDEX directory_targets_pending ON directory_approval_targets(approval_id,outcome,person_id);
CREATE INDEX directory_sources_kind_person ON directory_sources(source_type,person_id);

-- Preserve unknown years; prevent invalid partial birthdays even outside the API.
ALTER TABLE directory_people ADD CONSTRAINT directory_partial_birthday_valid CHECK (
 (birth_month IS NULL AND birth_day IS NULL) OR (birth_month IS NOT NULL AND birth_day IS NOT NULL AND
 birth_day<=extract(day FROM (make_date(2000,birth_month,1)+interval '1 month - 1 day')))
);
ALTER TABLE birthday_requests ADD CONSTRAINT birthday_request_day_valid CHECK (
 birthday_day<=extract(day FROM (make_date(2000,birthday_month,1)+interval '1 month - 1 day'))
);
