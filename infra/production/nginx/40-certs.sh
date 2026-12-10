#!/bin/sh
# Links nginx to the Let's Encrypt certificate, or a temporary self-signed one until it exists.
set -eu

live="/etc/letsencrypt/live/${MAIL_HOSTNAME}"
fallback="/etc/letsencrypt/selfsigned"
target="/etc/nginx/certs"
mkdir -p "$target"

if [ -f "$live/fullchain.pem" ] && [ -f "$live/privkey.pem" ]; then
  source_dir="$live"
elif [ -f "$fallback/fullchain.pem" ]; then
  source_dir="$fallback"
  echo "40-certs: no Let's Encrypt certificate yet, using the temporary self-signed one" >&2
else
  echo "40-certs: no certificate at all (did certs-bootstrap run?)" >&2
  exit 1
fi

ln -sfn "$source_dir/fullchain.pem" "$target/fullchain.pem"
ln -sfn "$source_dir/privkey.pem" "$target/privkey.pem"
