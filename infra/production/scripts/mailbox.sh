#!/bin/sh
# Manage mailboxes on the mail server.
#
#   scripts/mailbox.sh add-noreply              create the app's no-reply mailbox
#   scripts/mailbox.sh add <address>            new mailbox (password shown once)
#   scripts/mailbox.sh reset <address>          new password (shown once)
#   scripts/mailbox.sh del <address>            delete a mailbox and its mail
#   scripts/mailbox.sh list                     list mailboxes
#   scripts/mailbox.sh alias <alias> <target>   add an alias
#   scripts/mailbox.sh dkim                     create DKIM key, print DNS record
set -eu
cd "$(dirname "$0")/.."
[ -f docker-compose.yml ] && [ -f .env ] || { echo "run scripts/generate-secrets.sh first" >&2; exit 1; }

env_get() { sed -n "s/^$1=//p" .env | tail -n 1; }
MAIL_DOMAIN=$(env_get MAIL_DOMAIN)
setup() { docker compose exec -T mailserver setup "$@"; }
new_password() { openssl rand -base64 18 | tr -d '/+=' | cut -c1-20; }

check_address() {
  case "$1" in
    *@"$MAIL_DOMAIN") ;;
    *) echo "use an address on $MAIL_DOMAIN" >&2; exit 1 ;;
  esac
}

case "${1:-}" in
  add-noreply)
    password=$(env_get NOREPLY_MAIL_PASSWORD)
    [ -n "$password" ] || { echo "NOREPLY_MAIL_PASSWORD is blank: run scripts/generate-secrets.sh" >&2; exit 1; }
    setup email add "no-reply@$MAIL_DOMAIN" "$password"
    echo "no-reply@$MAIL_DOMAIN created (the app logs in with NOREPLY_MAIL_PASSWORD)"
    ;;
  add)
    [ $# -eq 2 ] || { echo "usage: $0 add <address>" >&2; exit 1; }
    check_address "$2"
    password=$(new_password)
    setup email add "$2" "$password"
    echo "Mailbox $2 created. Password (shown once, give it to them privately): $password"
    ;;
  reset)
    [ $# -eq 2 ] || { echo "usage: $0 reset <address>" >&2; exit 1; }
    check_address "$2"
    password=$(new_password)
    setup email update "$2" "$password"
    echo "New password for $2 (shown once): $password"
    ;;
  del)
    [ $# -eq 2 ] || { echo "usage: $0 del <address>" >&2; exit 1; }
    check_address "$2"
    printf "Delete %s and all its mail? Type the address again to confirm: " "$2"
    read -r confirm
    [ "$confirm" = "$2" ] || { echo "not deleted"; exit 1; }
    setup email del -y "$2"
    ;;
  list)
    setup email list
    ;;
  alias)
    [ $# -eq 3 ] || { echo "usage: $0 alias <alias> <target>" >&2; exit 1; }
    check_address "$2"
    setup alias add "$2" "$3"
    ;;
  dkim)
    setup config dkim keysize 2048 domain "$MAIL_DOMAIN"
    echo "Publish the TXT record above (or in the mail-config volume under rspamd/dkim/), then:"
    echo "  docker compose restart mailserver"
    ;;
  *)
    sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
    exit 1
    ;;
esac
