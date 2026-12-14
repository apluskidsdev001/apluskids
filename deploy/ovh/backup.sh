#!/usr/bin/env bash
# Coordinated database + media + settings backup on the deployed Ubuntu host.
source "$(dirname -- "${BASH_SOURCE[0]}")/common.sh"
require_root
require_docker
destination="${1:-/var/backups/apluskids}"
[[ "$destination" = /* && "$destination" != / ]] || fail 'Choose an absolute backup directory.'
install -d -m 0700 "$destination"
backup_dir="$destination/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -m 0700 "$backup_dir"
api_was_running="$(dc ps -q --status running api)"
restore_service() { if [[ -n "$api_was_running" ]]; then dc start api >/dev/null; fi; }
trap restore_service EXIT
dc stop api
dc exec -T db pg_dump -U postgres -d aplus_kids -Fc --no-owner --no-privileges > "$backup_dir/database.dump"
dc run --rm -T --no-deps --user 0 --entrypoint tar api -C /app/data -czf - . > "$backup_dir/media.tar.gz"
cp -a /etc/apluskids "$backup_dir/settings"
(cd "$backup_dir" && sha256sum database.dump media.tar.gz > SHA256SUMS)
echo "Backup written to $backup_dir. Copy it to separate storage."
