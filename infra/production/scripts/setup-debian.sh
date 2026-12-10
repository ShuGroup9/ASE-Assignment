#!/bin/sh
# One-time setup of a fresh Debian 13 server: Docker, firewall, auto-updates, fail2ban, swap.
#
#   sudo sh infra/production/scripts/setup-debian.sh
set -eu
[ "$(id -u)" -eq 0 ] || { echo "run as root (sudo)" >&2; exit 1; }
. /etc/os-release
[ "${ID:-}" = "debian" ] || { echo "this script is for Debian (found ${ID:-unknown})" >&2; exit 1; }

echo "- packages"
apt-get update
apt-get install -y ca-certificates curl openssl ufw unattended-upgrades fail2ban git

echo "- Docker"
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian ${VERSION_CODENAME} stable" \
  > /etc/apt/sources.list.d/docker.list
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker

echo "- firewall: SSH, HTTP, HTTPS, SMTP in"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 25/tcp
ufw --force enable
# Docker bypasses ufw; compose only publishes 80, 443 and 25.
echo "- Docker: $(docker --version)"

echo "- automatic security updates"
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "- fail2ban for SSH"
systemctl enable --now fail2ban

if [ "$(swapon --show | wc -l)" -eq 0 ]; then
  echo "- 2 GB swap file"
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "- checks"
if ss -ltn | grep -qE '[:.]25\s'; then
  echo "WARNING: something already listens on port 25 (an MTA such as exim4 or postfix). Remove it:"
  echo "  apt purge exim4-base postfix"
fi
echo "Docker: $(docker --version)"
echo "Compose: $(docker compose version)"
echo "Done."
