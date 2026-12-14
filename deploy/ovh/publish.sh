#!/usr/bin/env bash
source "$(dirname -- "${BASH_SOURCE[0]}")/common.sh"
require_root
require_docker
[[ $# == 0 || ( $# == 1 && "$1" == --enable-workers ) ]] || fail 'Usage: publish.sh [--enable-workers]'
dcp config --quiet
domain="$(dcp config --format json | python3 -c 'import json,sys; print(json.load(sys.stdin)["services"]["caddy"]["environment"]["DOMAIN"])')"
[[ "$domain" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]] || fail 'Invalid domain in settings.env.'
if [[ -z "$(dcp ps -q --status running caddy)" ]]; then
    if ss -Hltn '( sport = :80 or sport = :443 )' | grep -q .; then
        fail 'Port 80 or 443 is already in use. Integrate with the existing ingress before publishing.'
    fi
fi
dcp run --rm --no-deps --entrypoint caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
dcp up -d caddy
echo 'Waiting for HTTPS. DNS must point this domain to the VPS and ports 80/443 must be reachable.'
curl --fail --silent --show-error --retry 12 --retry-all-errors --retry-delay 5 --max-time 15 \
    --resolve "$domain:443:127.0.0.1" "https://$domain/api/v1/health" >/dev/null
curl --fail --silent --show-error "https://$domain/api/v1/health" >/dev/null
curl --fail --silent --show-error --resolve "$domain:443:127.0.0.1" "https://$domain/" >/dev/null
if [[ "${1:-}" == --enable-workers ]]; then
    # Do this only after the former installation has stopped processing this database's jobs.
    if grep -q '^APLUS_BACKGROUND_WORK_ENABLED=' "$APLUS_SETTINGS_FILE"; then
        sed -i 's/^APLUS_BACKGROUND_WORK_ENABLED=.*/APLUS_BACKGROUND_WORK_ENABLED=true/' "$APLUS_SETTINGS_FILE"
    else
        printf '\nAPLUS_BACKGROUND_WORK_ENABLED=true\n' >> "$APLUS_SETTINGS_FILE"
    fi
    dcp up -d --wait --wait-timeout 300 api web
fi
echo "HTTPS is responding at https://$domain"
echo 'Check existing login, media/ZIP downloads, and email/WhatsApp provider delivery in the browser.'
