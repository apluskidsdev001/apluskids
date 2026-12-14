#!/usr/bin/env bash
# Prelaunch: retain all identities/contact records and clear Kids Champ activity.
# The operator requested this policy; a complete private backup precedes cleanup.
source "$(dirname -- "${BASH_SOURCE[0]}")/common.sh"
require_root
require_docker
verify_release
[[ -f "$APLUS_SETTINGS_FILE" ]] || fail 'Installed settings are missing.'
[[ ! -e /etc/apluskids/profile-only-data-converted ]] || fail 'This prelaunch data conversion already committed. Resume verification/startup separately; do not clear later competition records.'
[[ -z "$(dc ps -q --status running api)" ]] || fail 'Stop the API before running this prelaunch data operation.'
workers="$(dc config --format json | python3 -c 'import json,sys; print(json.load(sys.stdin)["services"]["api"]["environment"]["APLUS_BACKGROUND_WORK_ENABLED"])')"
[[ "$workers" == false ]] || fail 'Keep background work paused for this prelaunch operation.'
dc exec -T db psql -X -w -U postgres -d aplus_kids -Atqc 'SELECT 1' >/dev/null

echo 'Verifying the already-restored media, accepting Windows or Linux checksum lines...'
if [[ -s "$APLUS_ROOT/migration/media.sha256" ]]; then
    dc run --rm -T --no-deps --user 10001 --entrypoint sh api -ec \
        'cd /app/data; tr -d "\r" | sha256sum --check -' < "$APLUS_ROOT/migration/media.sha256"
fi
dc run --rm -T --no-deps --user 0 --entrypoint sh api -ec \
    'test -d /app/data/kids-champ; test ! -L /app/data/kids-champ; test "$(readlink -f /app/data/kids-champ)" = /app/data/kids-champ'

install -d -m 0700 /var/backups/apluskids
backup_dir="$(mktemp -d /var/backups/apluskids/before-profiles-only-$(date -u +%Y%m%dT%H%M%SZ).XXXXXX)"
echo "Saving the complete current database, media, and settings in $backup_dir"
dc exec -T db pg_dump -U postgres -d aplus_kids -Fc --no-owner --no-privileges > "$backup_dir/database.dump"
dc exec -T db pg_restore --list < "$backup_dir/database.dump" >/dev/null
dc run --rm -T --no-deps --user 0 --entrypoint tar api -C /app/data -czf - . > "$backup_dir/media.tar.gz"
tar -tzf "$backup_dir/media.tar.gz" >/dev/null
cp -a /etc/apluskids "$backup_dir/settings"
(cd "$backup_dir" && sha256sum database.dump media.tar.gz > SHA256SUMS)

echo 'Clearing competition history while verifying all other database records stay identical...'
dc exec -T db psql -X -w -U postgres -d aplus_kids -v ON_ERROR_STOP=1 <<'SQL' | tee "$backup_dir/data-cleanup-receipt.txt"
\set ON_ERROR_STOP on
SET TIME ZONE 'UTC';
BEGIN;
SET LOCAL lock_timeout='15s';
SELECT pg_advisory_xact_lock(20411120, 601);
DO $guard$
BEGIN
    IF (SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank DESC LIMIT 1) <> '66' THEN
        RAISE EXCEPTION 'This prelaunch policy was reviewed for migration 66; review the current schema first';
    END IF;
END $guard$;
CREATE TEMP TABLE _profile_preservation(table_name text PRIMARY KEY, row_count bigint, digest text) ON COMMIT DROP;
DO $before$
DECLARE item record; n bigint; h text;
BEGIN
    FOR item IN SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename LOOP
        EXECUTE format('LOCK TABLE public.%I IN SHARE MODE',item.tablename);
        IF item.tablename = ANY(ARRAY['kids_champ_submissions','kids_champ_batches','kids_champ_calendar_tasks',
            'kids_champ_audit_log','kids_champ_message_campaigns','kids_champ_message_recipients','kids_champ_message_delivery_events']) THEN
            CONTINUE;
        ELSIF item.tablename='kids_champ_settings' THEN
            SELECT count(*),md5(coalesce(string_agg(md5((to_jsonb(t)-'active_zip_target_size'-'active_zip_started_at')::text),''
                ORDER BY md5((to_jsonb(t)-'active_zip_target_size'-'active_zip_started_at')::text)),'')) INTO n,h FROM kids_champ_settings t;
        ELSIF item.tablename='media_cleanup_jobs' THEN
            SELECT count(*),md5(coalesce(string_agg(md5(row_to_json(t)::text),'' ORDER BY md5(row_to_json(t)::text)),''))
                INTO n,h FROM media_cleanup_jobs t WHERE storage_scope IS DISTINCT FROM 'kids';
        ELSE
            EXECUTE format('SELECT count(*),md5(coalesce(string_agg(md5(row_to_json(t)::text),'''' ORDER BY md5(row_to_json(t)::text)),'''')) FROM public.%I t',item.tablename) INTO n,h;
        END IF;
        INSERT INTO _profile_preservation VALUES(item.tablename,n,h);
    END LOOP;
END $before$;
-- No CASCADE and no identity reset. Guest contacts/participants and their
-- identity merges, preferences, directory sources, users and children stay.
-- TRUNCATE avoids DELETE triggers that would change directory profile versions.
TRUNCATE TABLE public.kids_champ_message_delivery_events, public.kids_champ_message_recipients,
    public.kids_champ_message_campaigns, public.kids_champ_submissions,
    public.kids_champ_batches, public.kids_champ_calendar_tasks, public.kids_champ_audit_log;
UPDATE kids_champ_settings SET active_zip_target_size=NULL,active_zip_started_at=NULL
    WHERE active_zip_target_size IS NOT NULL OR active_zip_started_at IS NOT NULL;
DELETE FROM media_cleanup_jobs WHERE storage_scope='kids';
DO $after$
DECLARE item record; n bigint; h text;
BEGIN
    FOR item IN SELECT * FROM _profile_preservation ORDER BY table_name LOOP
        IF item.table_name='kids_champ_settings' THEN
            SELECT count(*),md5(coalesce(string_agg(md5((to_jsonb(t)-'active_zip_target_size'-'active_zip_started_at')::text),''
                ORDER BY md5((to_jsonb(t)-'active_zip_target_size'-'active_zip_started_at')::text)),'')) INTO n,h FROM kids_champ_settings t;
        ELSIF item.table_name='media_cleanup_jobs' THEN
            SELECT count(*),md5(coalesce(string_agg(md5(row_to_json(t)::text),'' ORDER BY md5(row_to_json(t)::text)),''))
                INTO n,h FROM media_cleanup_jobs t WHERE storage_scope IS DISTINCT FROM 'kids';
        ELSE
            EXECUTE format('SELECT count(*),md5(coalesce(string_agg(md5(row_to_json(t)::text),'''' ORDER BY md5(row_to_json(t)::text)),'''')) FROM public.%I t',item.table_name) INTO n,h;
        END IF;
        IF n<>item.row_count OR h<>item.digest THEN
            RAISE EXCEPTION 'Preservation check failed for %. Transaction rolled back.',item.table_name;
        END IF;
    END LOOP;
    IF EXISTS(SELECT 1 FROM directory_activities WHERE activity_type='KIDS_CHAMP') THEN
        RAISE EXCEPTION 'Competition activity remains. Transaction rolled back.';
    END IF;
END $after$;
SELECT 'Users/password hashes, children, guest identities, directory profiles and contacts preserved' AS verification;
SELECT 'users' AS retained_table,count(*) FROM users
UNION ALL SELECT 'registered_child_profiles',count(*) FROM child_profiles
UNION ALL SELECT 'guest_child_profiles',count(*) FROM kids_champ_guest_participants
UNION ALL SELECT 'guest_contacts',count(*) FROM kids_champ_guest_contacts
UNION ALL SELECT 'directory_profiles',count(*) FROM directory_people
UNION ALL SELECT 'imported_child_records',count(*) FROM imported_child_records;
SELECT 'submissions' AS cleared_table,count(*) FROM kids_champ_submissions
UNION ALL SELECT 'zip_batches',count(*) FROM kids_champ_batches
UNION ALL SELECT 'calendar_tasks',count(*) FROM kids_champ_calendar_tasks
UNION ALL SELECT 'competition_audit',count(*) FROM kids_champ_audit_log
UNION ALL SELECT 'message_campaigns',count(*) FROM kids_champ_message_campaigns;
COMMIT;
SQL
printf '%s\n' "$backup_dir" > /etc/apluskids/profile-only-data-converted

echo 'Removing only the backed-up competition files from the active Kids Champ directory...'
dc run --rm -T --no-deps --user 0 --entrypoint sh api -ec \
    'test ! -L /app/data/kids-champ; test "$(readlink -f /app/data/kids-champ)" = /app/data/kids-champ; find -P /app/data/kids-champ -xdev -mindepth 1 -depth -delete; chown 10001:10001 /app/data/kids-champ'
python3 - "$APLUS_ROOT/migration/media.sha256" "$backup_dir/remaining-media.sha256" <<'PY'
from pathlib import Path
import sys
lines=Path(sys.argv[1]).read_text(encoding='utf-8-sig').splitlines()
remaining=[line for line in lines if line and not line.split('  ',1)[1].startswith('kids-champ/')]
Path(sys.argv[2]).write_bytes(('\n'.join(remaining)+('\n' if remaining else '')).encode('utf-8'))
PY
if [[ -s "$backup_dir/remaining-media.sha256" ]]; then
    dc run --rm -T --no-deps --user 10001 --entrypoint sh api -ec \
        'cd /app/data; sha256sum --check -' < "$backup_dir/remaining-media.sha256"
fi
dc up -d --wait --wait-timeout 300 db api web nginx
bash "$APLUS_ROOT/deploy/ovh/check.sh"
printf '%s\n' "$APLUS_ROOT" > /etc/apluskids/release-directory
printf '%s\n' "$backup_dir" > /etc/apluskids/profiles-only-backup
echo 'Private deployment is running with all child/contact profiles and no old Kids Champ competition history.'
echo "Full pre-change backup: $backup_dir"
echo 'Background jobs remain paused. DNS and public HTTPS are the next steps.'
