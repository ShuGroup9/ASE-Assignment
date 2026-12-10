# Deployment guide (live demo)

Runs EngageTrack 2.0 on one Debian 13 server with its own domain and email. Everything is in
`infra/production/docker-compose.yml`.

## What runs

| Service | Purpose | Public |
|---|---|---|
| `nginx` | HTTPS for app and webmail | 80, 443 |
| `app` | The Next.js app (real GitHub/Trello) | via nginx |
| `postgres` | `auth_db`, `session_db`, `engagement_db` | no |
| `migrate` | Runs migrations, then exits | no |
| `purge` | Hourly cleanup of expired sessions/tokens | no |
| `mailserver` | SMTP, IMAP, spam filter, DKIM | 25 |
| `roundcube` | Webmail, behind a password gate | via nginx |
| `certbot` | Renews the Let's Encrypt certificate | no |

4 GB RAM is enough. There is no public sign-up: admins invite users.

## 1. Before you start

- Debian 13 server with a public IPv4 and sudo.
- **Outbound port 25 open.** Test: `nc -vz gmail-smtp-in.l.google.com 25`.
- **Reverse DNS (PTR)** of the server IP set to `MAIL_HOSTNAME`, or invites land in spam.
- Optional: GitHub OAuth app (callback `https://<APP_DOMAIN>/api/connections/github/callback`) and a
  Trello API key (allowed origin `https://<APP_DOMAIN>`).

## 2. DNS

Example: domain `example.com`, server IP `200.0.100.10`.

| Name | Type | Value |
|---|---|---|
| `demo.example.com` | A | `200.0.100.10` |
| `webmail.example.com` | A | `200.0.100.10` |
| `mail.example.com` | A | `200.0.100.10` |
| `example.com` | MX 10 | `mail.example.com` |
| `example.com` | TXT | `v=spf1 mx -all` |
| `_dmarc.example.com` | TXT | `v=DMARC1; p=quarantine; rua=mailto:postmaster@example.com` |
| `mail._domainkey.example.com` | TXT | from step 7 |

Wait until `dig +short demo.example.com` returns the IP before step 5.

## 3. Prepare the server

```sh
sudo apt-get update && sudo apt-get install -y git
sudo git clone https://github.com/ShuGroup9/ASE-Assignment.git /opt/ase-demo
sudo sh /opt/ase-demo/infra/production/scripts/setup-debian.sh   # Docker, firewall, updates, swap
cd /opt/ase-demo/infra/production                                # all later commands run here
```

## 4. Settings and secrets

```sh
./scripts/generate-secrets.sh   # creates .env with all passwords and keys
nano .env                       # set the domains and LETSENCRYPT_EMAIL
./scripts/generate-secrets.sh   # should say ".env is complete"
```

**Back up `.env`.** Without it, backups and stored GitHub/Trello connections can't be used.

## 5. Build and get the certificate

```sh
docker compose build
./scripts/init-certs.sh         # STAGING=1 for a test run
```

## 6. Start and create mailboxes

```sh
docker compose up -d
./scripts/mailbox.sh add-noreply              # do this within 2 minutes
./scripts/mailbox.sh add admin@example.com    # prints the password once
./scripts/mailbox.sh alias postmaster@example.com admin@example.com
docker compose ps                             # all running/healthy
```

If the mail server stopped before you added a mailbox, run `docker compose up -d` again.

## 7. DKIM

```sh
./scripts/mailbox.sh dkim
```

Publish the printed value as TXT at `mail._domainkey.<MAIL_DOMAIN>`, then `docker compose restart mailserver`.

## 8. Webmail gate

```sh
./scripts/webmail-gate.sh add demo   # 12+ character password
```

Webmail asks for this login first, then the mailbox login.

## 9. First admin

```sh
docker compose run --rm app pnpm auth:create-admin admin@example.com "Your Name"
```

Open the emailed (or printed) link, set a password and sign in. Then invite users under
**Admin -> Users** and set up teams under **Admin -> Teams**.

## 10. Go-live checks

- [ ] `https://<APP_DOMAIN>` loads with a valid certificate; `http://` redirects.
- [ ] `curl -s https://<APP_DOMAIN>/api/health` returns `200`.
- [ ] Webmail asks for the gate login.
- [ ] An invite to Gmail arrives in the inbox (check with https://www.mail-tester.com).
- [ ] GitHub/Trello connect and **Sync now** works.
- [ ] `nc -vz <server IP> 5432` fails from another machine.

## Operations

```sh
docker compose logs -f app                               # logs
sudo ./scripts/deploy.sh <commit sha>                    # update by hand to a commit on develop
```

Updates normally happen on their own: see below.

## Automatic deploys

`.github/workflows/deploy.yml` deploys every push to `develop` once CI has passed. It connects over SSH
as a `deploy` user whose key can only run `scripts/deploy.sh <sha>`. That script checks out exactly
that commit (it must be on `origin/develop`), rebuilds, restarts (migrations run first) and waits for
the app to be healthy. If it fails, it prints the logs and the command to roll back.
To redeploy by hand: **Actions -> Deploy -> Run workflow** on `develop`.

Anyone who can merge into `develop` can run code on the server this way, so keep branch protection on.

One-time setup:

1. On your own machine, make a key just for deploys:

   ```sh
   ssh-keygen -t ed25519 -N "" -C github-deploy -f deploy_key
   ```

2. On the server, add the `deploy` user, allow it to run only the deploy script as root, and install
   the public key with a forced command:

   ```sh
   sudo adduser --disabled-password --gecos "" deploy
   echo 'deploy ALL=(root) NOPASSWD: /opt/ase-demo/infra/production/scripts/deploy.sh' \
     | sudo tee /etc/sudoers.d/ase-deploy && sudo chmod 440 /etc/sudoers.d/ase-deploy
   sudo install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
   echo "command=\"sudo /opt/ase-demo/infra/production/scripts/deploy.sh \\\"\$SSH_ORIGINAL_COMMAND\\\"\",restrict $(cat deploy_key.pub)" \
     | sudo tee /home/deploy/.ssh/authorized_keys
   sudo chown deploy: /home/deploy/.ssh/authorized_keys && sudo chmod 600 /home/deploy/.ssh/authorized_keys
   ```

   (Copy `deploy_key.pub` to the server first, or paste its contents in place of `$(cat deploy_key.pub)`.)

3. In GitHub: **Settings -> Environments -> New environment** `production` (optionally limit it to `develop`), then add these environment secrets:

   | Secret | Value |
   |---|---|
   | `DEPLOY_HOST` | server IP or hostname |
   | `DEPLOY_USER` | `deploy` |
   | `DEPLOY_SSH_KEY` | contents of `deploy_key` (the private key) |
   | `DEPLOY_KNOWN_HOSTS` | output of `ssh-keyscan -t ed25519 <server>` |

   Then delete `deploy_key` from your machine.

4. Test: **Actions -> Deploy -> Run workflow** on `develop`.

**Backups:** add to root's crontab (`sudo crontab -e`):

```cron
30 3 * * * /opt/ase-demo/infra/production/scripts/backup.sh >> /var/log/ase-backup.log 2>&1
```

Saves databases and mail to `backups/<date>/` for 14 days. Copy them and `.env` off the server.

**Restore** on a fresh server:

1. Do steps 3-5 with the same `.env`.
2. `docker compose up -d postgres`, then
   `gunzip -c postgres.sql.gz | docker compose exec -T postgres psql -U postgres`
3. `docker compose up -d mailserver && docker compose stop mailserver`, then
   `docker run --rm -v ase-demo_mail-data:/r/mail-data -v ase-demo_mail-config:/r/mail-config -v "$PWD/backups/<date>":/b alpine:3 tar xzf /b/mail.tar.gz -C /r`
4. `docker compose up -d`

**Expired invite:** use **Send reset link** in Admin -> Users (valid 30 minutes).

**Mailboxes** are separate from app accounts; deleting a user doesn't delete their mailbox.

## Security

- Only ports 80, 443 and 25 are public. Never add `ports:` to other services (Docker bypasses `ufw`).
- TLS 1.3 only, with HSTS.
- Logins are rate-limited; fail2ban bans IPs after repeated failed mail logins.
- Secrets live only in `.env` and `secrets/`, both git-ignored.
