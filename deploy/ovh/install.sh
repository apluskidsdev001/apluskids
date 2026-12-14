#!/usr/bin/env bash
# First installation only: restores the bundled snapshot into empty volumes.
source "$(dirname -- "${BASH_SOURCE[0]}")/common.sh"
require_root
require_docker
verify_release
command -v python3 >/dev/null || fail 'python3 is required.'
for utility in curl tar sha256sum ss; do
    command -v "$utility" >/dev/null || fail "Required command $utility is missing. Install the Ubuntu curl/coreutils/tar/iproute2 packages."
done
[[ -f "$APLUS_ROOT/private/settings.env" && -f "$APLUS_ROOT/migration/database.dump" ]] || fail 'Private migration payload is missing.'
[[ ! -e /etc/apluskids ]] || fail '/etc/apluskids already exists. Preserve it; this is a first-install command.'
for volume in apluskids_postgres_data apluskids_media_data; do
    if docker volume inspect "$volume" >/dev/null 2>&1; then
        fail "Volume $volume already exists. Restore into a fresh installation; do not delete existing data."
    fi
done
if [[ -n "$(docker ps -aq --filter label=com.docker.compose.project=apluskids)" ]]; then
    fail 'An apluskids deployment already exists on this server.'
fi
# Build before installing /etc settings or creating database volumes, so a
# failed dependency download can be retried without touching an installation.
APLUS_SETTINGS_FILE="$APLUS_ROOT/private/settings.env" dc build api web
install -d -m 0700 /etc/apluskids /etc/apluskids/secrets
install -m 0600 "$APLUS_ROOT/private/settings.env" "$APLUS_SETTINGS_FILE"
# Only root can traverse the parent directory. Container users need readable file mounts.
for secret in "$APLUS_ROOT"/private/secrets/*; do
    [[ -f "$secret" && ! -L "$secret" ]] || fail 'Invalid bundled secret file.'
    install -m 0444 "$secret" "/etc/apluskids/secrets/$(basename -- "$secret")"
done
dc config --quiet
# tar extraction under umask 077 makes host scripts owner-only. PostgreSQL
# executes this non-secret bind mount as its own UID inside the container.
chmod 0755 "$APLUS_ROOT/deploy/postgres/10-application-role.sh"
dc up -d --wait --wait-timeout 180 db
table_count="$(dc exec -T db psql -X -U postgres -d aplus_kids -Atqc "SELECT count(*) FROM pg_tables WHERE schemaname='public'")"
[[ "$table_count" == 0 ]] || fail 'Target database is not empty. No restore was attempted.'
echo 'Restoring the current database snapshot...'
dc exec -T db pg_restore -U postgres -d aplus_kids --no-owner --no-privileges \
    --role=aplus_app --single-transaction --exit-on-error < "$APLUS_ROOT/migration/database.dump"
dc exec -T db psql -X -U postgres -d aplus_kids -v ON_ERROR_STOP=1 < "$APLUS_ROOT/migration/verify-database.sql"
dc exec -T db psql -X -U postgres -d aplus_kids -v ON_ERROR_STOP=1 < "$APLUS_ROOT/migration/relocate-media.sql"
echo 'Restoring and checking uploaded files...'
dc run --rm -T --no-deps --user 0 --entrypoint sh api -ec \
    'test -z "$(find /app/data -mindepth 1 -maxdepth 1 -print -quit)"; tar -xzf - -C /app/data --no-same-owner; chown -R 10001:10001 /app/data' \
    < "$APLUS_ROOT/migration/media.tar.gz"
if [[ -s "$APLUS_ROOT/migration/media.sha256" ]]; then
    dc run --rm -T --no-deps --user 10001 --entrypoint sh api -ec \
        'cd /app/data; tr -d "\r" | sha256sum --check --quiet -' < "$APLUS_ROOT/migration/media.sha256"
fi
dc up -d --wait --wait-timeout 300 api web nginx
bash "$APLUS_ROOT/deploy/ovh/check.sh"
if python3 -c 'import json,sys; sys.exit(json.load(open(sys.argv[1])).get("data_policy") != "all-child-profiles-without-old-kids-champ-history")' "$APLUS_ROOT/RELEASE.json"; then
    printf '%s\n' 'Applied through a fresh profiles-only release' > /etc/apluskids/profile-only-data-converted
fi
python3 -c 'import json,sys; n=json.load(open(sys.argv[1]))["preexisting_missing_media"]; print(f"Source snapshot contains {n} previously missing media reference(s); see migration/missing-media.json.")' "$APLUS_ROOT/RELEASE.json"
printf '%s\n' "$APLUS_ROOT" > /etc/apluskids/release-directory
echo 'Private deployment restored and healthy. Background delivery and cleanup remain paused.'
echo 'Next: point aplustv.lk DNS to this VPS, then run sudo bash deploy/ovh/publish.sh.'
