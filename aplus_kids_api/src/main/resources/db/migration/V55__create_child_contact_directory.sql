-- Editable directory; imported tables remain the immutable reconciliation baseline.
CREATE TABLE directory_location_sources (
    id TEXT PRIMARY KEY, url TEXT NOT NULL, sha256 TEXT NOT NULL, retrieved_at TIMESTAMPTZ NOT NULL DEFAULT now(), metadata JSONB NOT NULL DEFAULT '{}'
);
CREATE TABLE directory_areas (
    code TEXT PRIMARY KEY, parent_code TEXT REFERENCES directory_areas(code), kind TEXT NOT NULL CHECK(kind IN ('PROVINCE','DISTRICT','DS','GN')),
    name TEXT NOT NULL, province_code TEXT, district_code TEXT, source_id TEXT REFERENCES directory_location_sources(id)
);
CREATE INDEX directory_areas_name ON directory_areas(lower(name));
CREATE INDEX directory_areas_parent ON directory_areas(parent_code);
CREATE INDEX directory_areas_district ON directory_areas(district_code,kind);
CREATE TABLE directory_places (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, district_code TEXT NOT NULL REFERENCES directory_areas(code),
    area_code TEXT REFERENCES directory_areas(code), kind TEXT NOT NULL DEFAULT 'LOCALITY', source_id TEXT REFERENCES directory_location_sources(id),
    created_by UUID, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(name,district_code,kind)
);
CREATE INDEX directory_places_search ON directory_places(lower(name),district_code);
CREATE TABLE directory_location_aliases (
    id BIGSERIAL PRIMARY KEY, alias TEXT NOT NULL, area_code TEXT REFERENCES directory_areas(code), place_id UUID REFERENCES directory_places(id),
    approved_by UUID, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), CHECK((area_code IS NULL) <> (place_id IS NULL))
);
CREATE INDEX directory_alias_lookup ON directory_location_aliases(lower(alias));
CREATE TABLE directory_people (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), full_name TEXT NOT NULL DEFAULT '', birth_date DATE, birth_month INTEGER, birth_day INTEGER,
    recorded_age TEXT, address TEXT, country_code VARCHAR(2), province_code TEXT REFERENCES directory_areas(code), district_code TEXT REFERENCES directory_areas(code),
    place_id UUID REFERENCES directory_places(id), hometown TEXT, original_district TEXT,
    location_status TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK(location_status IN ('UNKNOWN','INVALID','AMBIGUOUS','DERIVED','CONFIRMED')),
    state TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(state IN ('ACTIVE','ARCHIVED','MERGED','ERASED')),
    merged_into UUID REFERENCES directory_people(id), version BIGINT NOT NULL DEFAULT 0, edited BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK((birth_month IS NULL AND birth_day IS NULL) OR (birth_month BETWEEN 1 AND 12 AND birth_day BETWEEN 1 AND 31)),
    CHECK(birth_date IS NULL OR (extract(month FROM birth_date)=birth_month AND extract(day FROM birth_date)=birth_day))
);
CREATE INDEX directory_people_state ON directory_people(state,created_at,id);
CREATE INDEX directory_people_dob ON directory_people(birth_date) WHERE state='ACTIVE';
CREATE INDEX directory_people_birthday ON directory_people(birth_month,birth_day);
CREATE INDEX directory_people_location ON directory_people(country_code,province_code,district_code);
CREATE INDEX directory_people_location_review ON directory_people(location_status);
CREATE INDEX directory_people_name ON directory_people(lower(full_name));
CREATE TABLE directory_sources (
    source_type TEXT NOT NULL CHECK(source_type IN ('IMPORTED','REGISTERED','GUEST','BIRTHDAY')), source_id UUID NOT NULL,
    person_id UUID NOT NULL REFERENCES directory_people(id), account_type TEXT, account_id UUID, original JSONB NOT NULL,
    observed_version TEXT NOT NULL DEFAULT '', linked_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(source_type,source_id)
);
CREATE INDEX directory_sources_person ON directory_sources(person_id,source_type);
CREATE INDEX directory_sources_account ON directory_sources(account_type,account_id);
CREATE TABLE directory_methods (
    person_id UUID NOT NULL REFERENCES directory_people(id), kind TEXT NOT NULL CHECK(kind IN ('PHONE','EMAIL')),
    value TEXT NOT NULL, original TEXT, verified BOOLEAN NOT NULL DEFAULT false,
    PRIMARY KEY(person_id,kind,value)
);
CREATE INDEX directory_methods_value ON directory_methods(kind,value,person_id);
CREATE TABLE directory_revisions (
    id BIGSERIAL PRIMARY KEY, person_id UUID NOT NULL REFERENCES directory_people(id), actor_id UUID,
    action TEXT NOT NULL, reason TEXT NOT NULL, before_data JSONB NOT NULL, after_data JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX directory_revisions_person ON directory_revisions(person_id,id DESC);
CREATE TABLE directory_approvers (user_id UUID PRIMARY KEY REFERENCES users(public_id) ON DELETE CASCADE, assigned_by UUID NOT NULL, assigned_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE directory_selections (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), actor_id UUID NOT NULL, filters JSONB NOT NULL DEFAULT '{}', created_at TIMESTAMPTZ NOT NULL DEFAULT now(), expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '1 hour');
CREATE TABLE directory_selection_items (selection_id UUID REFERENCES directory_selections(id) ON DELETE CASCADE, person_id UUID REFERENCES directory_people(id), version BIGINT NOT NULL, PRIMARY KEY(selection_id,person_id));
CREATE TABLE directory_approvals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), action TEXT NOT NULL CHECK(action IN ('ARCHIVE','RESTORE','MERGE','UNDO_MERGE','EDIT','LOCATION_REPAIR','LOCATION_ALIAS','ACCOUNT_ARCHIVE','ACCOUNT_RESTORE','ACCOUNT_PURGE')),
    requester_id UUID NOT NULL, approver_id UUID, reason TEXT NOT NULL, decision_reason TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','APPLYING','APPLIED','PARTIAL','REJECTED','CANCELLED','EXPIRED','FAILED')),
    payload JSONB NOT NULL DEFAULT '{}', result TEXT, total INTEGER NOT NULL DEFAULT 0, processed INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '7 days', decided_at TIMESTAMPTZ, applied_at TIMESTAMPTZ,
    CHECK(approver_id IS NULL OR approver_id<>requester_id)
);
CREATE INDEX directory_approvals_queue ON directory_approvals(status,created_at);
CREATE TABLE directory_approval_targets (
    approval_id UUID REFERENCES directory_approvals(id) ON DELETE CASCADE, person_id UUID REFERENCES directory_people(id), version BIGINT NOT NULL,
    snapshot JSONB NOT NULL DEFAULT '{}', outcome TEXT NOT NULL DEFAULT 'PENDING', PRIMARY KEY(approval_id,person_id)
);
CREATE TABLE directory_merges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), approval_id UUID NOT NULL REFERENCES directory_approvals(id), survivor_id UUID NOT NULL REFERENCES directory_people(id),
    before_data JSONB NOT NULL, after_versions JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), undone_at TIMESTAMPTZ
);
CREATE TABLE directory_duplicate_dismissals (
    first_id UUID REFERENCES directory_people(id), second_id UUID REFERENCES directory_people(id), first_version BIGINT NOT NULL, second_version BIGINT NOT NULL,
    actor_id UUID NOT NULL, reason TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(first_id,second_id), CHECK(first_id<second_id)
);
CREATE TABLE directory_saved_views (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES users(public_id) ON DELETE CASCADE, name VARCHAR(80) NOT NULL, filters JSONB NOT NULL, UNIQUE(user_id,name));
CREATE TABLE directory_erasure_tombstones (source_type TEXT NOT NULL, source_id UUID NOT NULL, fingerprint TEXT, approval_id UUID NOT NULL, erased_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(source_type,source_id));

-- Birthday requests have real persisted events. Media are private and never publicly served.
CREATE TABLE birthday_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), request_key UUID NOT NULL UNIQUE, user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    child_name VARCHAR(120) NOT NULL, birthday_month INTEGER NOT NULL CHECK(birthday_month BETWEEN 1 AND 12), birthday_day INTEGER NOT NULL CHECK(birthday_day BETWEEN 1 AND 31),
    recorded_age VARCHAR(40), hometown VARCHAR(120), phone_one VARCHAR(24) NOT NULL, phone_two VARCHAR(24), message TEXT,
    payment_mode TEXT NOT NULL CHECK(payment_mode IN ('slip','online')), status TEXT NOT NULL DEFAULT 'RECEIVED',
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE birthday_request_media (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), request_id UUID NOT NULL REFERENCES birthday_requests(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK(kind IN ('PHOTO','SLIP')), original_name VARCHAR(255) NOT NULL, media_type TEXT NOT NULL, content BYTEA NOT NULL, CHECK(octet_length(content)<=10485760)
);

-- Calendar birthday observation is separate from age. Never infer a missing year.
CREATE FUNCTION directory_birthday_in_year(m INTEGER,d INTEGER,y INTEGER) RETURNS DATE LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN m IS NULL OR d IS NULL THEN NULL ELSE make_date(y,m,least(d,extract(day FROM (make_date(y,m,1)+interval '1 month - 1 day'))::int)) END
$$;
CREATE FUNCTION directory_normal_phone(raw TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN digits ~ '^0[0-9]{9}$' THEN '+94'||substr(digits,2) WHEN digits ~ '^94[0-9]{9}$' THEN '+'||digits WHEN raw ~ '^\+[1-9][0-9 ()-]{6,22}$' AND length(digits) BETWEEN 7 AND 15 THEN '+'||digits ELSE NULL END
 FROM (SELECT regexp_replace(coalesce(raw,''),'[ ()+\-]','','g') AS digits) t
$$;
