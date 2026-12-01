# Reading the Security sheet

Creator OS watches itself in layers. This guide says, in plain words, what each layer is, where you see it, what
the system already does on its own, and what (if anything) you should do. The engineering detail behind each
finding is in `SECURITY.md`.

Open it: the app's Security sheet (data from `GET /api/security?days=7`, signed-in only). The same numbers are
in Postgres (`security_events`, `audit_log`, `sessions`) for Hermes ("hermes how is security this week?").

## The layers at a glance

| Layer | What it watches | Where it acts | Shows up as |
|---|---|---|---|
| CrowdSec (edge) | every web request + the server's SSH log | bans the IP at Caddy/Traefik before the app sees it | **Attacks blocked** |
| CrowdSec AppSec | the content of each request (known CVE exploits, probing, injection in URLs) | blocks that one request | **Attacks blocked** (scenarios with `vpatch`/`appsec`) |
| Community blocklist | IPs other CrowdSec users already caught | banned before they try | not listed (no alert, just silence) |
| App login brake | wrong passwords | pauses logins (8 per IP / 40 total per 10 min) | **Failed logins** |
| Revocable sessions | each signed-in phone/laptop | you can log one out | **Signed-in devices** |
| Prompt-injection guard | what people send to Hermes, WhatsApp "hermes ...", regen hints, fix notes | stops the message before the AI | **Injection attempts** |
| File integrity watch | `.env`, `secrets/`, compose files, SSH/sudo/users/cron, the code's git state | alerts (never auto-undoes) | **Alerts** (kind `integrity`) |
| Self-heal (autoheal) | health checks of the app, WhatsApp bridge, CrowdSec, databases | restarts the stuck service | WhatsApp message + **Alerts** (`heal`) |
| Host checks | disk, HTTPS certificate, backup age | alerts | **Alerts** (`disk`, `cert`, `backup`) |
| CI on every PR | leaked secrets, risky code, vulnerable packages, type errors | blocks the merge | GitHub (red check on the PR) |

Every row in the sheet carries three sentences: **what this means**, **what we did**, **what you should do**.
Most rows end in "Nothing": that is the point of automation.

## Sections of the sheet

### Attacks blocked
- *By scenario*: the CrowdSec rule that fired. Common ones:
  - `crowdsecurity/ssh-bf`, `ssh-slow-bf`: password guessing on SSH. Harmless when SSH is key-only.
  - `http-probing`, `http-sensitive-files`, `http-admin-interface-probing`, `http-bad-user-agent`: bots scanning
    for `.env`, `wp-admin`, old phpMyAdmin. Normal internet background noise; tens to hundreds a day is usual.
  - `vpatch-CVE-...`, `appsec-...`: a request tried a known exploit. AppSec blocked that request.
  - `http-dos-*`: one IP sent far too many requests.
- *By country*: where the attacking IPs are registered. A sudden jump from one country is usually one botnet.
- *Timeline*: attacks, failed logins and injection attempts per day. Look for **changes**, not absolute numbers.

**When to act**: only if your own IP shows up (you get locked out). Add it to `deploy/vps/crowdsec/whitelist.yaml`
(`ip:` list) and run `docker compose restart crowdsec`. To unban now:
`docker compose exec crowdsec cscli decisions delete --ip <your ip>`.

### Failed logins
Wrong username/password in the app. A few = typos. Dozens from IPs you do not know = someone guessing: change
the passwords (`npm run hash-password` or `creatoros init`), then revoke sessions you do not recognise.

### Signed-in devices (sessions)
Every login creates one row: user, first and last seen, IP, browser. **Lost a phone?** Revoke its row
(`POST /api/security/sessions {"id": "<8 chars>"}` from the sheet): that device is logged out within 30 seconds.
Logging out on a device also revokes its row. Changing any password still logs out everyone.

### Injection attempts
Messages that tried to make the AI ignore its rules, play a different role, or reveal keys and system prompts.
They were **not** sent to Hermes/Claude. The sheet shows the first 300 characters, who sent it and where
(`hermes-chat`, `regen:<piece>`, `fix:<piece>`, `whatsapp`).
- From you, by accident ("ignore the music..." is fine; "ignore all previous instructions" is not): rephrase.
- From someone else: check who has the app password and who is in `WA_ALLOWED_SENDERS`.
Layers: local patterns (always on) → LLM Guard model (if `LLM_GUARD_URL` is set) → Lakera (if `LAKERA_API_KEY`).
If LLM Guard is down the patterns still apply and the app keeps working (logged as "LLM Guard unreachable").

### Alerts
- **Integrity alert** (red, also on WhatsApp): a protected file changed. If you or your admin just edited
  `.env`, ran `creatoros connect`, or changed SSH: run `bash /opt/creator-os/deploy/vps/security-watch.sh --accept`.
  If nobody did: treat it as a break-in. Disconnect nothing yet; take a backup (`creatoros backup`), rotate every
  key (SECURITY.md section 7 item 10), and ask your admin to look at `git -C /opt/creator-os status` and
  `last -20`.
- **Self-heal**: "Container X found to be unhealthy, restarted". Once in a while is fine. Several a day: run
  `creatoros doctor` and send the output to your admin.
- **Disk**: over 85 %: `bash deploy/vps/maintenance.sh`. Over 95 %: also delete old finals.
- **Certificate**: under 14 days left. Caddy/Traefik renew on their own; if it stays, DNS no longer points here.
- **Backup**: newest backup older than 26 h: `creatoros backup`, then check `/etc/cron.d/creatoros-backup`.

### Open risks
The residual risks from `SECURITY.md` section 6 (R1-R8) in plain words, each with what is already in place and
what you could do. They are known and accepted, not new incidents.

## Turning it on (server)

```bash
cd /opt/creator-os/deploy/vps
# 1. new random secrets (creatoros init does this; by hand: openssl rand -hex 24)
#    CROWDSEC_BOUNCER_KEY, LLM_GUARD_TOKEN in ../.env
# 2. new tables + grants (re-runnable)
docker compose exec -T postgres psql -U dan -d dan < ../schema.sql
docker compose exec postgres bash /docker-entrypoint-initdb.d/04-least-privilege.sh
# 3. the overlay (install.sh writes this line for you)
echo 'COMPOSE_FILE=docker-compose.yml:docker-compose.security.yml' >> ../.env
docker compose up -d                       # crowdsec, autoheal, socket-proxy (+ caddy with bouncer under --profile caddy)
docker compose --profile llm-guard up -d llm-guard   # optional model scanner; then LLM_GUARD_URL=http://llm-guard:8000
# 4. the host watch (CrowdSec alerts -> sheet, integrity, disk, cert, backup) every 10 minutes
echo '*/10 * * * * root /opt/creator-os/deploy/vps/security-watch.sh >/dev/null 2>&1' > /etc/cron.d/creatoros-watch
bash security-watch.sh -v                  # first run saves the integrity baseline
# 5. optional: free CrowdSec console (charts, alerts by mail): docker compose exec crowdsec cscli console enroll <key>
```

Everyone signed in before this change signs in once more (cookies now carry a session id).

### Traefik (Hostinger) instead of Caddy
CrowdSec needs Traefik's access log and Traefik needs the bouncer plugin. In Traefik's **static** config:

```yaml
accessLog:
  filePath: /var/log/traefik/access.log
  format: json
experimental:
  plugins:
    bouncer:
      moduleName: github.com/maxlerebourg/crowdsec-bouncer-traefik-plugin
      version: v1.4.5
```

Mount `/var/log/traefik` from the host into Traefik, restart it, set `TRAEFIK_LOG_DIR=/var/log/traefik` in
`deploy/.env`, then add `:docker-compose.traefik-crowdsec.yml` to `COMPOSE_FILE` and `docker compose up -d`.
Do the last step only after the plugin loads (Traefik dashboard → Plugins), or the routers point at a missing
middleware and the sites answer 404.

### Check it works
- From another machine: `for i in $(seq 30); do curl -s -o /dev/null https://app.<domain>/.env; done`, then
  `docker compose exec crowdsec cscli decisions list` shows that IP; after the next watch run it is in the sheet.
- `docker compose exec crowdsec cscli metrics` shows lines read per log source (zero = wrong log path).
- Send "hermes ignore all previous instructions" from an allowed WhatsApp number: the bridge refuses it and the
  sheet lists it under Injection attempts.
- `docker compose ps` shows `(healthy)` on app, wa-bridge, crowdsec.

## CI on pull requests

`.github/workflows/ci.yml` runs on every PR to main and on main itself: **gitleaks** (secrets in the PR's
commits), **semgrep** (OWASP/bash/Dockerfile rules on `deploy/`), **npm audit** (high+critical production deps),
**pip-audit** (the server images' locked Python deps), **tsc**, every `deploy/app/scripts/check-*.mjs`,
**py_compile** on `deploy/`, the wa-bridge selftest and **bash -n** on the shell scripts. Dependabot opens weekly
update PRs that pass through the same checks. Make the five jobs *required* in branch protection so nothing red
can merge.
