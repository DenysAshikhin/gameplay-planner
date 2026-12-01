# Deploying gameplayplanner.com

How the site gets from `main` to the VPS, and how to set the VPS up or fix it.

## How it works

1. A push to `main` runs `.github/workflows/release.yml` on GitHub. It checks the code (lint, typecheck), builds the
   site, packages it (`npm run package` → `dist/`, a self-contained Node server), and runs the E2E tests against
   that package. If everything passes, it publishes the package as a GitHub release (`build-<date>-<commit>`, with
   a SHA-256 checksum and a build attestation). Only the 5 newest releases are kept.
2. On the VPS, `gameplay-planner-update.timer` runs `gameplay-planner-update.service` every 2 minutes:
   - `fetch-release.sh` (user `gp-deploy`) downloads a new release, checks the checksum and unpacks it into
     `/srv/gameplay-planner/releases/<tag>`.
   - `activate-release.sh` (root) points `/srv/gameplay-planner/current` at it, restarts the site and checks it
     answers. If it doesn't, it goes back to the previous release and marks the new one `<tag>.failed`, so it isn't
     tried again. The 3 newest releases are kept.
3. `gameplay-planner.service` runs `node server.js` from `current/` as user `gameplay`, on `127.0.0.1:3000` (HTTP).
   It can't write anywhere except its image cache, `/var/cache/gameplay-planner`.
4. nginx serves HTTPS (HTTP/2) with a Let's Encrypt certificate and passes requests to the site. Port 80 redirects
   everything to `https://www.gameplayplanner.com`, except Let's Encrypt's checks. The bare domain redirects to www.

## Files in this folder

| File | Goes to (on the VPS) |
|---|---|
| `fetch-release.sh`, `activate-release.sh` | `/usr/local/lib/gameplay-planner/` (root:root 755) |
| `systemd/*` | `/etc/systemd/system/` |
| `nginx/gameplayplanner.conf` | `/etc/nginx/conf.d/` (nginx.org package; its `default.conf` removed) |
| `nginx/gameplayplanner-tls.conf`, `nginx/gameplayplanner-headers.conf` | `/etc/nginx/snippets/` |

Changing a file here doesn't change the VPS: copy it there and reload (`systemctl daemon-reload`, or
`nginx -t && systemctl reload nginx`).

## Everyday commands (on the VPS, as root)

```bash
systemctl status gameplay-planner                    # the site
journalctl -u gameplay-planner -n 50                 # its log
journalctl -u gameplay-planner-update -n 30          # deploys
systemctl start gameplay-planner-update              # deploy now instead of waiting
ls -l /srv/gameplay-planner/current                  # which release is live
cat /srv/gameplay-planner/current/BUILD_INFO.json    # its commit
```

**Roll back by hand** to an older release still in `releases/`:

```bash
cd /srv/gameplay-planner
ln -sfn releases/<older-tag> current.new && mv -T current.new current
systemctl restart gameplay-planner
touch releases/<bad-tag>.failed                      # so the timer doesn't switch back to it
```

Or revert the bad commit on `main`; the fixed build deploys by itself.

## Certificate

Let's Encrypt via certbot (snap), webroot `/var/www/letsencrypt`. `snap.certbot.renew.timer` renews it automatically
and the deploy hook `/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh` reloads nginx. Check with
`certbot certificates` and `certbot renew --dry-run`.

Fallback, the Sectigo certificate: put the certificate + CA bundle (`cat cert.crt ca-bundle > sectigo-fullchain.crt`)
and its key in `/etc/ssl/gameplayplanner/` (key root:root 600), swap the commented lines in
`snippets/gameplayplanner-tls.conf`, then `nginx -t && systemctl reload nginx`.

## Setting up a VPS from scratch

As root on Ubuntu 22.04+:

```bash
# Node 24 (NodeSource) and nginx (nginx.org stable; needs 1.25.1+ for 'http2 on')
# -> see https://github.com/nodesource/distributions and https://nginx.org/en/linux_packages.html
mkdir -p /etc/nginx/snippets && rm -f /etc/nginx/conf.d/default.conf

useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin gameplay
useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin gp-deploy
install -d -m 755 /srv/gameplay-planner /usr/local/lib/gameplay-planner /var/www/letsencrypt
install -d -o gp-deploy -g gp-deploy -m 755 /srv/gameplay-planner/releases
install -m 755 fetch-release.sh activate-release.sh /usr/local/lib/gameplay-planner/
install -m 644 systemd/* /etc/systemd/system/
systemctl daemon-reload
systemctl enable gameplay-planner.service
systemctl enable --now gameplay-planner-update.timer    # the first run fetches and starts the site

snap install --classic certbot
certbot certonly --webroot -w /var/www/letsencrypt -d gameplayplanner.com -d www.gameplayplanner.com
# then the nginx files from the table above, and the reload hook:
printf '#!/bin/sh\nsystemctl reload nginx\n' > /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
chmod 755 /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
```

`certbot certonly --webroot` needs port 80 already serving `/.well-known/acme-challenge/` from
`/var/www/letsencrypt` (the first server block in `gameplayplanner.conf`).

## Snapshots and CI

E2E snapshots whose content depends on fonts (image positions, chart axis labels) are kept per platform
(`.../windows/`, `.../linux/`). The Linux ones are recorded in CI's container: run the workflow by hand with
"Record missing Linux E2E snapshots", download the `linux-snapshots` artifact and commit the new files.
