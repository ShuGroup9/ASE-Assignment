#!/bin/sh
# Creates .env if missing and fills blank secrets. Safe to re-run.
set -eu
cd "$(dirname "$0")/.."
[ -f docker-compose.yml ] && [ -f .env.example ] || { echo "run this from infra/production/scripts" >&2; exit 1; }
command -v openssl >/dev/null || { echo "openssl is needed (apt install openssl)" >&2; exit 1; }

umask 077
if [ ! -f .env ]; then
  cp .env.example .env
  echo "created .env"
fi
chmod 600 .env

# Set KEY only if it is blank.
fill() {
  if grep -q "^$1=\$" .env; then
    sed -i.bak "s|^$1=\$|$1=$2|" .env && rm -f .env.bak
    echo "generated $1"
  fi
}

for key in POSTGRES_PASSWORD AUTH_OWNER_PASSWORD AUTH_APP_PASSWORD SESSION_OWNER_PASSWORD SESSION_APP_PASSWORD \
  ENGAGEMENT_OWNER_PASSWORD ENGAGEMENT_APP_PASSWORD NOREPLY_MAIL_PASSWORD; do
  fill "$key" "$(openssl rand -hex 24)"
done
fill TOKEN_VAULT_KEY "$(openssl rand -base64 32)"
fill ROUNDCUBE_DES_KEY "$(openssl rand -hex 12)"

mkdir -p secrets/nginx
[ -f secrets/nginx/webmail.htpasswd ] || : > secrets/nginx/webmail.htpasswd
chmod 700 secrets
chmod 755 secrets/nginx
chmod 644 secrets/nginx/webmail.htpasswd

missing=""
for key in APP_DOMAIN WEBMAIL_DOMAIN MAIL_HOSTNAME MAIL_DOMAIN LETSENCRYPT_EMAIL; do
  grep -q "^$key=." .env || missing="$missing $key"
done
if [ -n "$missing" ]; then
  echo "Now edit infra/production/.env and set:$missing"
else
  echo ".env is complete"
fi
