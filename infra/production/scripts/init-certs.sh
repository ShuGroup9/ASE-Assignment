#!/bin/sh
# Gets the first Let's Encrypt certificate. DNS must point here and port 80 must be open.
#
#   scripts/init-certs.sh            real certificate
#   STAGING=1 scripts/init-certs.sh  test certificate (dry run)
set -eu
cd "$(dirname "$0")/.."
[ -f docker-compose.yml ] && [ -f .env ] || { echo "run scripts/generate-secrets.sh first" >&2; exit 1; }

env_get() { sed -n "s/^$1=//p" .env | tail -n 1; }
APP_DOMAIN=$(env_get APP_DOMAIN)
WEBMAIL_DOMAIN=$(env_get WEBMAIL_DOMAIN)
MAIL_HOSTNAME=$(env_get MAIL_HOSTNAME)
LETSENCRYPT_EMAIL=$(env_get LETSENCRYPT_EMAIL)
for v in APP_DOMAIN WEBMAIL_DOMAIN MAIL_HOSTNAME LETSENCRYPT_EMAIL; do
  eval "value=\${$v}"
  [ -n "$value" ] || { echo "set $v in .env first" >&2; exit 1; }
done

echo "1/4 temporary certificate so nginx can start"
docker compose run --rm certs-bootstrap

echo "2/4 starting nginx (serves the Let's Encrypt challenge on port 80)"
docker compose up -d --no-deps nginx

echo "3/4 asking Let's Encrypt for $APP_DOMAIN, $WEBMAIL_DOMAIN, $MAIL_HOSTNAME"
docker compose run --rm --entrypoint certbot certbot certonly \
  --webroot -w /var/www/certbot \
  --cert-name "$MAIL_HOSTNAME" -d "$MAIL_HOSTNAME" -d "$APP_DOMAIN" -d "$WEBMAIL_DOMAIN" \
  --email "$LETSENCRYPT_EMAIL" --agree-tos --no-eff-email --non-interactive \
  ${STAGING:+--staging}

echo "4/4 switching nginx to the new certificate"
docker compose exec nginx sh -c '/docker-entrypoint.d/40-certs.sh && nginx -s reload'

echo "Done."
