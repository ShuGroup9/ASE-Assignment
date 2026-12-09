#!/bin/sh
# Manage the webmail password gate. Empty by default, so nobody can open webmail.
#
#   scripts/webmail-gate.sh add <name>    add a login (prompts for password)
#   scripts/webmail-gate.sh del <name>    remove a login
#   scripts/webmail-gate.sh list          list logins
set -eu
cd "$(dirname "$0")/.."
file="secrets/nginx/webmail.htpasswd"
[ -f "$file" ] || { echo "run scripts/generate-secrets.sh first" >&2; exit 1; }

name="${2:-}"
case "${1:-}" in
  add)
    case "$name" in ''|*:*|*' '*) echo "usage: $0 add <name> (no spaces or colons)" >&2; exit 1 ;; esac
    printf "Password for %s (at least 12 characters): " "$name"
    trap 'stty echo' EXIT INT TERM
    stty -echo; IFS= read -r password; stty echo; echo
    [ "${#password}" -ge 12 ] || { echo "too short" >&2; exit 1; }
    hash=$(printf '%s' "$password" | openssl passwd -6 -stdin)
    grep -v "^$name:" "$file" > "$file.tmp" || true
    printf '%s:%s\n' "$name" "$hash" >> "$file.tmp"
    mv "$file.tmp" "$file"
    chmod 644 "$file"
    echo "$name can now pass the webmail gate"
    ;;
  del)
    [ -n "$name" ] || { echo "usage: $0 del <name>" >&2; exit 1; }
    grep -v "^$name:" "$file" > "$file.tmp" || true
    mv "$file.tmp" "$file"
    chmod 644 "$file"
    echo "$name removed"
    ;;
  list)
    cut -d: -f1 "$file"
    ;;
  *)
    sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'
    exit 1
    ;;
esac
