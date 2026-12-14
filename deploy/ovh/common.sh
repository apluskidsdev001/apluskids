#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
APLUS_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
APLUS_SETTINGS_FILE="${APLUS_SETTINGS_FILE:-/etc/apluskids/settings.env}"
fail() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
require_root() { [[ $(id -u) == 0 ]] || fail 'Run this command with sudo.'; }
require_docker() {
    command -v docker >/dev/null || fail 'Install Docker first: bash deploy/ovh/install-docker-ubuntu.sh'
    docker compose version >/dev/null || fail 'Docker Compose plugin is required.'
    docker info >/dev/null 2>&1 || fail 'Docker daemon is unavailable.'
}
dc() {
    docker compose --env-file "$APLUS_SETTINGS_FILE" \
        -f "$APLUS_ROOT/deploy/compose.yml" "$@"
}
dcp() {
    docker compose --env-file "$APLUS_SETTINGS_FILE" \
        -f "$APLUS_ROOT/deploy/compose.yml" -f "$APLUS_ROOT/deploy/compose.public.yml" "$@"
}
verify_release() {
    [[ -f "$APLUS_ROOT/release.sha256" ]] || fail 'Use an assembled release archive, not the working source folder.'
    (cd "$APLUS_ROOT" && sha256sum --check --quiet release.sha256) || fail 'Release checksum verification failed.'
}
