#!/bin/sh
# Deploy one commit of develop to this server: check it out, rebuild, restart, wait for health.
#
#   sudo scripts/deploy.sh <40-character commit sha>
#
# Run by the GitHub Actions "Deploy" workflow over SSH or by hand.
# Only commits that are on origin/develop are accepted. Migrations run automatically
set -eu

sha=${1:-}
case "$sha" in
  *[!0-9a-f]*|'') echo "usage: $0 <commit sha>" >&2; exit 1 ;;
esac
[ "${#sha}" -eq 40 ] || { echo "give the full 40-character commit sha" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || { echo "run as root (sudo)" >&2; exit 1; }

cd "$(dirname "$0")/.."
[ -f docker-compose.yml ] && [ -f .env ] || { echo "run scripts/generate-secrets.sh first" >&2; exit 1; }
repo=$(git rev-parse --show-toplevel)

echo "== Fetching develop"
git -C "$repo" fetch --quiet origin develop
git -C "$repo" merge-base --is-ancestor "$sha" origin/develop 2>/dev/null \
  || { echo "$sha is not on origin/develop; refusing to deploy" >&2; exit 1; }

previous=$(git -C "$repo" rev-parse HEAD)
if [ "$previous" = "$sha" ]; then
  echo "== $sha is already checked out; rebuilding anyway"
fi
git -C "$repo" diff --quiet HEAD -- || { echo "tracked files were edited on the server; commit or discard them first" >&2; exit 1; }
git -C "$repo" checkout --quiet --detach "$sha"
echo "== Checked out $(git -C "$repo" log -1 --format='%h %s')"

echo "== Building"
docker compose build --quiet

echo "== Starting (migrations run first)"
docker compose up -d --remove-orphans

echo "== Waiting for the app to be healthy"
i=0
while :; do
  id=$(docker compose ps -q app)
  status=$( [ -n "$id" ] && docker inspect -f '{{.State.Health.Status}}' "$id" 2>/dev/null || echo starting)
  [ "$status" = healthy ] && break
  i=$((i + 1))
  if [ "$i" -ge 60 ] || [ "$status" = unhealthy ]; then
    echo "app is $status after $((i * 5))s. Logs:" >&2
    docker compose logs --tail 50 migrate app >&2 || true
    echo "To roll back: sudo $0 $previous" >&2
    exit 1
  fi
  sleep 5
done

docker image prune -f >/dev/null
echo "== Deployed $sha"
