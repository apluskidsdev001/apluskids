-- V64: Security, privacy erasure, lifecycle synchronization, and index hardening.
-- Preserves all existing view column names and types while fixing:
--   1. AUDIT-013: Link authenticated birthday requests to their REGISTERED account in directory_source_feed/directory_sources.
--   2. AUDIT-019: Synchronize user status/deleted_at transitions into directory_people.state (ACTIVE <-> ARCHIVED).
--   3. AUDIT-038: Normalize GUEST phone_e164 through directory_normal_phone().
--   4. AUDIT-039: Preserve birthday second_phone when directory_sync_source() refreshes methods.
--   5. AUDIT-059: Mark non-Sri-Lankan country codes as CONFIRMED in directory_resolved_feed.
--   6. AUDIT-061: Add missing indexes on legacy_contact_import_rows and directory_location_aliases.

CREATE OR REPLACE VIEW directory_source_feed AS
SELECT 'IMPORTED'::text source_type,
       r.public_id source_id,
       r.full_name,
       r.birth_date,
       r.birth_month,
       r.birth_day,
       r.recorded_age,
       r.address,
       NULL::text country_code,
       NULL::text province,
       r.district,
       NULL::text hometown,
       c.phone_e164,
       NULL::text email,
       NULL::text account_type,
       NULL::uuid account_id,
       r.source_fingerprint observed_version,
       to_jsonb(r) - 'id' - 'contact_id' || jsonb_build_object('phone', c.phone_e164) original,
       r.created_at,
       false archived
FROM imported_child_records r
LEFT JOIN imported_contacts c ON c.id = r.contact_id
UNION ALL
SELECT 'REGISTERED',
       c.public_id,
       c.full_name,
       c.date_of_birth,
       extract(month FROM c.date_of_birth)::int,
       extract(day FROM c.date_of_birth)::int,
       NULL,
       c.address,
       c.country_code::text,
       c.province,
       NULL,
       c.hometown,
       u.phone_e164,
       u.email,
       'REGISTERED',
       u.public_id,
       md5(concat_ws('|', c.version, c.full_name, c.date_of_birth, c.address, c.country_code, c.province, c.hometown, c.deleted_at, u.phone_e164, u.email, u.status, u.deleted_at)),
       jsonb_build_object('full_name', c.full_name, 'birth_date', c.date_of_birth, 'country_code', c.country_code, 'province', c.province, 'hometown', c.hometown, 'address', c.address, 'phone', u.phone_e164, 'email', u.email, 'source_version', c.version),
       c.created_at,
       c.deleted_at IS NOT NULL OR u.deleted_at IS NOT NULL OR u.status <> 'ACTIVE'
FROM child_profiles c
JOIN users u ON u.id = c.user_id
UNION ALL
SELECT 'GUEST',
       c.public_id,
       c.child_name,
       c.date_of_birth,
       extract(month FROM c.date_of_birth)::int,
       extract(day FROM c.date_of_birth)::int,
       NULL,
       NULL,
       g.country_code::text,
       c.province,
       NULL,
       c.hometown,
       coalesce(directory_normal_phone(g.phone_e164), g.phone_e164),
       g.email,
       'GUEST',
       g.public_id,
       md5(concat_ws('|', c.version, c.child_name, c.date_of_birth, c.province, c.hometown, c.merged_at, g.phone_e164, g.email, g.deleted_at)),
       jsonb_build_object('full_name', c.child_name, 'birth_date', c.date_of_birth, 'country_code', g.country_code, 'province', c.province, 'hometown', c.hometown, 'phone', g.phone_e164, 'email', g.email, 'source_version', c.version),
       c.created_at,
       c.merged_at IS NOT NULL OR g.deleted_at IS NOT NULL
FROM kids_champ_guest_participants c
JOIN kids_champ_guest_contacts g ON g.id = c.guest_contact_id
UNION ALL
SELECT 'BIRTHDAY',
       b.id,
       b.child_name,
       NULL,
       b.birthday_month,
       b.birthday_day,
       b.recorded_age,
       NULL,
       NULL,
       NULL,
       NULL,
       b.hometown,
       directory_normal_phone(b.phone_one),
       NULL,
       CASE WHEN u.public_id IS NOT NULL THEN 'REGISTERED'::text ELSE NULL::text END,
       u.public_id,
       md5(concat_ws('|', b.status, u.public_id, b.phone_one, b.phone_two)),
       jsonb_build_object('full_name', b.child_name, 'birth_month', b.birthday_month, 'birth_day', b.birthday_day, 'recorded_age', b.recorded_age, 'hometown', b.hometown, 'phone', b.phone_one, 'second_phone', b.phone_two),
       b.submitted_at,
       false
FROM birthday_requests b
LEFT JOIN users u ON u.id = b.user_id;

CREATE OR REPLACE VIEW directory_resolved_feed AS
SELECT f.*,
       coalesce(d.code, t.district_code) resolved_district,
       coalesce(d.province_code, p.code) resolved_province,
       CASE WHEN d.code IS NOT NULL THEN 'LK' ELSE nullif(f.country_code, '') END resolved_country,
       CASE
         WHEN d.code IS NOT NULL OR p.code IS NOT NULL THEN 'DERIVED'
         WHEN nullif(f.country_code, '') IS NOT NULL AND f.country_code <> 'LK' THEN 'CONFIRMED'
         WHEN coalesce(f.district, '') <> '' THEN 'INVALID'
         ELSE 'UNKNOWN'
       END resolved_status
FROM directory_source_feed f
LEFT JOIN directory_areas d ON d.kind = 'DISTRICT' AND lower(d.name) = lower(trim(f.district))
LEFT JOIN directory_areas p ON p.kind = 'PROVINCE' AND lower(p.name) = lower(trim(f.province)) AND f.country_code = 'LK'
LEFT JOIN directory_unique_locality_district t ON f.country_code = 'LK' AND t.province_code = p.code AND t.name = lower(trim(f.hometown));

CREATE OR REPLACE FUNCTION directory_sync_source(kind TEXT, ref UUID) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  f record;
  linked UUID;
  changed BOOLEAN;
  work_edited BOOLEAN;
  second_phone TEXT;
BEGIN
  IF EXISTS(SELECT 1 FROM directory_erasure_tombstones WHERE source_type = kind AND source_id = ref) THEN RETURN; END IF;
  SELECT * INTO f FROM directory_resolved_feed WHERE source_type = kind AND source_id = ref;
  IF NOT FOUND THEN
    SELECT person_id INTO linked FROM directory_sources WHERE source_type = kind AND source_id = ref;
    DELETE FROM directory_sources WHERE source_type = kind AND source_id = ref;
    IF linked IS NOT NULL AND NOT EXISTS(SELECT 1 FROM directory_sources WHERE person_id = linked) THEN
      UPDATE directory_people SET state = 'ARCHIVED', version = version + 1, updated_at = now() WHERE id = linked AND state = 'ACTIVE';
    END IF;
    RETURN;
  END IF;
  SELECT person_id, observed_version IS DISTINCT FROM f.observed_version INTO linked, changed FROM directory_sources WHERE source_type = kind AND source_id = ref;
  IF linked IS NULL THEN
    linked := ref;
    INSERT INTO directory_people(id, full_name, birth_date, birth_month, birth_day, recorded_age, address, country_code, province_code, district_code, hometown, original_district, location_status, state)
    VALUES(linked, coalesce(f.full_name, ''), f.birth_date, f.birth_month, f.birth_day, f.recorded_age, f.address, f.resolved_country, f.resolved_province, f.resolved_district, f.hometown, f.district, f.resolved_status, CASE WHEN f.archived THEN 'ARCHIVED' ELSE 'ACTIVE' END);
    INSERT INTO directory_sources(source_type, source_id, person_id, account_type, account_id, original, observed_version)
    VALUES(kind, ref, linked, f.account_type, f.account_id, f.original, f.observed_version);
    changed := true;
  ELSIF changed THEN
    UPDATE directory_sources SET original = f.original, observed_version = f.observed_version, account_type = f.account_type, account_id = f.account_id WHERE source_type = kind AND source_id = ref;
    SELECT edited INTO work_edited FROM directory_people WHERE id = linked FOR UPDATE;
    IF NOT coalesce(work_edited, false) THEN
      UPDATE directory_people SET full_name = coalesce(f.full_name, ''), birth_date = f.birth_date, birth_month = f.birth_month, birth_day = f.birth_day, address = f.address,
        country_code = f.resolved_country, province_code = f.resolved_province, district_code = f.resolved_district, hometown = f.hometown, location_status = f.resolved_status WHERE id = linked;
    END IF;
    IF f.archived THEN
      IF NOT EXISTS (
        SELECT 1 FROM directory_sources ds
        JOIN directory_source_feed sf ON sf.source_type = ds.source_type AND sf.source_id = ds.source_id
        WHERE ds.person_id = linked AND NOT sf.archived
      ) THEN
        UPDATE directory_people SET state = 'ARCHIVED' WHERE id = linked AND state = 'ACTIVE';
      END IF;
    ELSE
      UPDATE directory_people SET state = 'ACTIVE' WHERE id = linked AND state = 'ARCHIVED' AND NOT coalesce(work_edited, false);
    END IF;
    UPDATE directory_people SET version = version + 1, updated_at = now() WHERE id = linked;
  END IF;
  IF changed AND NOT coalesce((SELECT edited FROM directory_people WHERE id = linked), false) THEN
    DELETE FROM directory_methods WHERE person_id = linked;
    IF nullif(f.phone_e164, '') IS NOT NULL THEN
      INSERT INTO directory_methods VALUES(linked, 'PHONE', f.phone_e164, f.phone_e164, false) ON CONFLICT DO NOTHING;
    END IF;
    second_phone := directory_normal_phone(f.original ->> 'second_phone');
    IF nullif(second_phone, '') IS NOT NULL THEN
      INSERT INTO directory_methods VALUES(linked, 'PHONE', second_phone, f.original ->> 'second_phone', false) ON CONFLICT DO NOTHING;
    END IF;
    IF nullif(f.email, '') IS NOT NULL THEN
      INSERT INTO directory_methods VALUES(linked, 'EMAIL', lower(f.email), f.email, false) ON CONFLICT DO NOTHING;
    END IF;
  END IF;
END $$;

DROP TRIGGER IF EXISTS directory_user_contact_sync ON users;
CREATE TRIGGER directory_user_contact_sync
  AFTER UPDATE OF phone_e164, email, status, deleted_at ON users
  FOR EACH ROW EXECUTE FUNCTION directory_contact_trigger();

-- Backfill existing authenticated birthday sources so account ownership is bound before future purges.
UPDATE directory_sources s
SET account_type = 'REGISTERED',
    account_id = u.public_id
FROM birthday_requests b
JOIN users u ON u.id = b.user_id
WHERE s.source_type = 'BIRTHDAY'
  AND s.source_id = b.id
  AND s.account_id IS NULL;

-- Backfill existing non-Sri-Lankan unedited directory records from UNKNOWN to CONFIRMED.
UPDATE directory_people
SET location_status = 'CONFIRMED'
WHERE NOT edited
  AND location_status = 'UNKNOWN'
  AND nullif(country_code, '') IS NOT NULL
  AND country_code <> 'LK';

-- Performance indexes for directory sheets and place-alias lookups.
CREATE INDEX IF NOT EXISTS legacy_contact_import_rows_kind_sheet_idx
  ON legacy_contact_import_rows (row_kind, sheet_name);

CREATE INDEX IF NOT EXISTS directory_location_aliases_place_idx
  ON directory_location_aliases (place_id);
