#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

release="${1:?pass the commit SHA}"
root="${PORTAL_ROOT:-$HOME/corporate-portal}"
repository="${PORTAL_IMAGE_REPOSITORY:?set the image repository}"
project="${PORTAL_PROJECT:-portal}"
[[ "$release" =~ ^[0-9a-f]{40}$ ]]
[[ "$repository" =~ ^[a-z0-9.:/_-]+$ ]]
[[ -s "$root/.env" && -d "$root/releases/$release" ]]

mkdir -p "$root/backups"
exec 9>"$root/deploy.lock"
flock -x 9

previous=
if [[ -s "$root/active-release" ]]; then
    read -r previous < "$root/active-release"
    [[ "$previous" =~ ^[0-9a-f]{40}$ ]]
fi

compose() {
    local sha="$1"
    shift
    local config="$root/releases/$sha"
    BACKEND_IMAGE="$repository/backend:$sha" FRONTEND_IMAGE="$repository/frontend:$sha" \
        docker compose --env-file "$root/.env" -p "$project" \
        -f "$config/docker-compose.yml" -f "$config/docker-compose.release.yml" "$@"
}

smoke() {
    local sha="$1"
    local address
    address=$(compose "$sha" port frontend 8080) || return
    curl -fsS --max-time 10 "http://$address/healthz" >/dev/null &&
        curl -fsS --max-time 10 "http://$address/api/ready" >/dev/null &&
        curl -fsS --max-time 10 "http://$address/api/openapi.json" >/dev/null
}

rollback() {
    status=$?
    trap - ERR
    compose "$release" ps || true
    compose "$release" logs --tail=80 || true
    if [[ -n "$previous" && "$previous" != "$release" ]]; then
        echo "Restoring application images from $previous"
        if compose "$previous" up -d --wait --wait-timeout 120 --no-build --pull never && smoke "$previous"; then
            echo "Previous release is healthy"
        else
            echo "Previous release also failed. Inspect logs and restore from backup if required." >&2
        fi
    fi
    exit "$status"
}

if [[ "${PORTAL_PULL_IMAGES:-true}" == true ]]; then
    compose "$release" pull backend frontend
fi
compose "$release" up -d --wait --wait-timeout 120 db

backup=$(mktemp "$root/backups/$release-XXXXXXXX.dump")
if ! compose "$release" exec -T db sh -ec 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$backup"; then
    rm -f -- "$backup"
    echo "Database backup failed" >&2
    exit 1
fi

trap rollback ERR
compose "$release" run --rm --no-deps backend alembic upgrade head
compose "$release" up -d --wait --wait-timeout 120 --no-build --pull never
smoke "$release"
printf '%s\n' "$release" > "$root/active-release.next"
mv -- "$root/active-release.next" "$root/active-release"
trap - ERR
echo "Release $release is healthy. Backup: $backup"
