#!/usr/bin/env bash
# Operator recovery for an initialized PostgreSQL volume before application restore.
# Does not remove volumes, replace existing passwords, or restore over user tables.
source "$(dirname -- "${BASH_SOURCE[0]}")/common.sh"
require_root
require_docker
verify_release
[[ -f "$APLUS_SETTINGS_FILE" ]] || fail 'Installed /etc/apluskids/settings.env is required.'
for utility in python3 curl tar sha256sum; do
    command -v "$utility" >/dev/null || fail "Missing required command: $utility"
done
[[ -f "$APLUS_ROOT/migration/database.dump" && -f "$APLUS_ROOT/migration/media.tar.gz" ]] || fail 'Original migration payload is missing.'
dc config --quiet
[[ -z "$(dc ps -q --status running api)" ]] || fail 'The API is already running. Inspect the existing installation before recovery.'
docker image inspect apluskids-api:local >/dev/null 2>&1 || fail 'The previously built API image is missing.'
workers="$(dc config --format json | python3 -c 'import json,sys; print(json.load(sys.stdin)["services"]["api"]["environment"]["APLUS_BACKGROUND_WORK_ENABLED"])')"
[[ "$workers" == false ]] || fail 'Keep APLUS_BACKGROUND_WORK_ENABLED=false during first-install recovery.'

echo 'Fixing read/execute access to the non-secret PostgreSQL initialization script...'
chmod 0755 "$APLUS_ROOT/deploy/postgres/10-application-role.sh"
# A previously initialized cluster skips init scripts. Start without --wait,
# then use the maintenance database until the application database exists.
dc up -d db
ready=false
for attempt in {1..45}; do
    if dc exec -T db psql -X -w -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
        ready=true
        break
    fi
    sleep 1
done
[[ "$ready" == true ]] || fail 'PostgreSQL did not accept a maintenance connection. Inspect docker compose logs db.'

echo 'Creating the application role/database only if they are missing...'
dc exec -T db sh -ec 'export APLUS_APP_PASSWORD="$(cat /run/secrets/db_password)"; exec psql -X -w -U postgres -d postgres -v ON_ERROR_STOP=1' <<'SQL'
\getenv app_password APLUS_APP_PASSWORD
DO $guard$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='aplus_app'
        AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR NOT rolcanlogin)) THEN
        RAISE EXCEPTION 'Existing aplus_app role has unexpected privileges or cannot log in; manual review required';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_database WHERE datname='aplus_kids'
        AND pg_get_userbyid(datdba)<>'aplus_app') THEN
        RAISE EXCEPTION 'Existing aplus_kids database has a different owner; manual review required';
    END IF;
END $guard$;
SELECT format('CREATE ROLE aplus_app LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='aplus_app')
\gexec
SELECT 'CREATE DATABASE aplus_kids OWNER aplus_app'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname='aplus_kids')
\gexec
SQL

echo 'Checking the application credentials and empty restore target...'
dc exec -T db sh -ec 'export PGPASSWORD="$(cat /run/secrets/db_password)" PGCONNECT_TIMEOUT=5; exec psql -X -w -h 127.0.0.1 -U aplus_app -d aplus_kids -v ON_ERROR_STOP=1 -Atqc "SELECT 1"' >/dev/null
table_count="$(dc exec -T db psql -X -w -U postgres -d aplus_kids -Atqc "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p','m') AND n.nspname NOT LIKE 'pg_%' AND n.nspname<>'information_schema'")"
[[ "$table_count" == 0 ]] || fail 'Application tables already exist. No database restore was attempted; preserve this volume and inspect it.'
dc exec -T db psql -X -w -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
    'REVOKE ALL ON DATABASE aplus_kids FROM PUBLIC; GRANT CONNECT ON DATABASE aplus_kids TO aplus_app;'
# Check media before importing any records. An occupied volume is never cleared.
dc run --rm -T --no-deps --user 0 --entrypoint sh api -ec \
    'test -z "$(find /app/data -mindepth 1 -maxdepth 1 -print -quit)"' || fail 'Media volume is not empty. No database restore was attempted.'

echo 'Restoring the original snapshot into the empty application database...'
dc exec -T db pg_restore -U postgres -d aplus_kids --no-owner --no-privileges \
    --role=aplus_app --single-transaction --exit-on-error < "$APLUS_ROOT/migration/database.dump"
dc exec -T db psql -X -w -U postgres -d aplus_kids -v ON_ERROR_STOP=1 < "$APLUS_ROOT/migration/verify-database.sql"
dc exec -T db psql -X -w -U postgres -d aplus_kids -v ON_ERROR_STOP=1 < "$APLUS_ROOT/migration/relocate-media.sql"
dc run --rm -T --no-deps --user 0 --entrypoint sh api -ec \
    'test -z "$(find /app/data -mindepth 1 -maxdepth 1 -print -quit)"; tar -xzf - -C /app/data --no-same-owner; chown -R 10001:10001 /app/data' \
    < "$APLUS_ROOT/migration/media.tar.gz"
if [[ -s "$APLUS_ROOT/migration/media.sha256" ]]; then
    dc run --rm -T --no-deps --user 10001 --entrypoint sh api -ec \
        'cd /app/data; tr -d "\r" | sha256sum --check --quiet -' < "$APLUS_ROOT/migration/media.sha256"
fi
dc up -d --wait --wait-timeout 300 db api web nginx
bash "$APLUS_ROOT/deploy/ovh/check.sh"
if python3 -c 'import json,sys; sys.exit(json.load(open(sys.argv[1])).get("data_policy") != "all-child-profiles-without-old-kids-champ-history")' "$APLUS_ROOT/RELEASE.json"; then
    printf '%s\n' 'Applied through a fresh profiles-only release' > /etc/apluskids/profile-only-data-converted
fi
printf '%s\n' "$APLUS_ROOT" > /etc/apluskids/release-directory
echo 'Recovery completed: database and media restored; private application checks passed.'
echo 'Background jobs remain paused. Continue with DNS/HTTPS after checking the application.'
