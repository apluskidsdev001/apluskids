#!/usr/bin/env bash
source "$(dirname -- "${BASH_SOURCE[0]}")/common.sh"
require_root
require_docker
dc config --quiet
curl --fail --silent --show-error --retry 10 --retry-connrefused --retry-delay 1 --max-time 5 http://127.0.0.1:8080/healthz >/dev/null
curl --fail --silent --show-error http://127.0.0.1:8080/api/v1/health >/dev/null
curl --fail --silent --show-error http://127.0.0.1:8080/ >/dev/null
dc exec -T db psql -X -U postgres -d aplus_kids -v ON_ERROR_STOP=1 -c \
    "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 1"
dc ps db api web nginx
echo 'Database, API, frontend, and private proxy checks passed.'
