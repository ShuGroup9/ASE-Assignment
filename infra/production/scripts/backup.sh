#!/bin/sh
# Backs up databases and mail to backups/<date>/, keeping 14 days. Copy backups off the server too.

set -eu
cd "$(dirname "$0")/.."
[ -f docker-compose.yml ] || { echo "run from infra/production/scripts" >&2; exit 1; }

umask 077
stamp=$(date +%Y-%m-%d-%H%M)
dest="$(pwd)/backups/$stamp"
mkdir -p "$dest"

echo "[backup] databases -> $dest/postgres.sql.gz"
docker compose exec -T postgres pg_dumpall --username postgres | gzip > "$dest/postgres.sql.gz"

echo "[backup] mail -> $dest/mail.tar.gz"
docker run --rm \
  -v ase-demo_mail-data:/backup-src/mail-data:ro \
  -v ase-demo_mail-config:/backup-src/mail-config:ro \
  -v "$dest":/backup-dest \
  alpine:3 sh -c 'umask 077 && tar czf /backup-dest/mail.tar.gz -C /backup-src mail-data mail-config'

# Delete backups older than 14 days.
find "$(pwd)/backups" -mindepth 1 -maxdepth 1 -type d \
  -name '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]-[0-9][0-9][0-9][0-9]' -mtime +14 \
  -exec rm -rf -- {} +

echo "[backup] done: $(du -sh "$dest" | cut -f1)"
