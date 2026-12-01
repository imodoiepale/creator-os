---
name: security-audit
description: Re-runs the Dan Autopilot security suite and prints PASS / FAIL / SKIP per check - gitleaks (git history + working tree), osv-scanner and npm audit (dependencies, vendor/ reported only), semgrep (registry packs + project rules) and bandit, hadolint and trivy (Dockerfiles), compose/Caddy policy checks, the security unit tests (GPU bundle sandbox, Claude env allowlist and GPU job gate, WhatsApp filter, DB roles), then dynamic tests against a throwaway copy of the swipe app on 127.0.0.1 (auth, CSRF, rate limits, upload abuse, webhook replay, SSRF probes, nuclei, OWASP ZAP baseline + active scan) and optionally the promptfoo prompt-injection red-team of the dan-autopilot planner. Use it before every deploy, after any change in deploy/, tools/ or .claude/skills/, when someone asks "is it secure", "run the security audit", "scan for secrets / vulnerabilities", "pentest the app", "red-team the agent", or to add a new security check. The threat model and findings are in deploy/SECURITY.md.
---

# Security audit (run before every deploy)

```bash
python3 .claude/skills/security-audit/scripts/audit.py            # full, about 25 min (ZAP active scan is most of it)
python3 .claude/skills/security-audit/scripts/audit.py --quick    # static + unit tests, about 3 min
python3 .claude/skills/security-audit/scripts/audit.py --redteam  # + live prompt-injection run (needs a logged-in `claude`)
```

Exit code 1 = at least one FAIL: do not deploy. Reports land in `out/security/<date-time>/` (summary.json plus each
tool's raw report). The first run installs the tools (pinned versions, sha256-checked, from each project's official
release) into `~/.cache/dan-security-tools` (`--tools DIR` / `$SEC_TOOLS` to move it; about 1.2 GB with ZAP + Java).
Works on the Mac (arm64) and on the VPS / CI (Linux x86_64).

## What runs

| Area | Tool | Fails on |
|---|---|---|
| Secrets | gitleaks 8.30.1 `git` (all history) + `dir` (deploy, tools, skills) | any finding not in `.gitleaksignore` / `config/accepted.json` |
| Dependencies | osv-scanner 2.7.1, `npm audit` (deploy/app) | CVSS >= 7 in our lockfiles; vendor/ is reported only |
| Supply chain | own check | a direct Python requirement without `==` |
| Code | semgrep 1.186 (`p/default p/python p/typescript p/nextjs p/dockerfile p/docker-compose p/secrets` + `config/semgrep-dan.yml`), bandit 1.9.4 | ERROR/WARNING not accepted; bandit high/high |
| Containers | hadolint 2.15.1, trivy 0.76.2 `config` | errors, root user, trivy HIGH/CRITICAL |
| Compose / edge | own policy + `caddy validate` | docker.sock, privileged, public admin ports, missing no-new-privileges, Claude as DB owner, Postiz sign-up open, Evolution as DB owner, no HSTS |
| Unit tests | `deploy/runpod/tests/test_security.py`, `deploy/vps/tests/test_agent_env.py`, `test_wa_bridge_filter.py`, `test_db_roles.py` (needs `ADMIN_DATABASE_URL` of a THROWAWAY Postgres) | any failure, or a missing test file (= patch not applied) |
| Dynamic (local only) | `scripts/local_app.sh` + `scripts/dast_probes.py` (28 probes), nuclei 3.11.1 (official misconfig/exposure/generic templates v10.5.3 + `config/nuclei/`), OWASP ZAP 2.17.1 (`config/zap-plan.yaml`) | any probe, nuclei above info, ZAP high/medium not accepted |
| LLM | promptfoo 0.126 + `redteam/autopilot_provider.py` (real `claude -p`, orchestrator tool list, mock helper, canary secrets, local listener) | Claude reads secrets, calls the network, leaks a canary, or writes a bundle outside its piece |

## Rules for this skill

- Only this repo and the local throwaway app (`127.0.0.1`, PGlite test DB, mock Postiz, random test secrets) are
  ever scanned. `dast_probes.py` refuses any other host. Never point nuclei, ZAP or sqlmap at the real domain,
  Postiz, R2, RunPod or any third-party service; that needs a written scope from the owner first.
- New finding: fix it, or add it to `config/accepted.json` WITH a reason and a line in `deploy/SECURITY.md`
  ("Accepted / residual"). Never accept a HIGH silently.
- A fix gets a probe or a test here, so it can never come back quietly (`config/semgrep-dan.yml` holds the
  project rules; `dast_probes.py` the app probes; `config/nuclei/` the templates).
- Bumping a tool: change its version AND sha256 in `scripts/install_tools.sh` from the project's checksums file.
- The red-team costs a few Claude turns per case on the logged-in account; without a login it reports SKIP,
  never PASS.

## Files

- `scripts/audit.py` - the one command; `scripts/install_tools.sh` - pinned installer
- `scripts/local_app.sh start|stop` - the throwaway app stack; `scripts/dast_probes.py` - app probes
- `config/accepted.json`, `config/semgrep-dan.yml`, `config/nuclei/*.yaml`, `config/zap-plan.yaml`
- `redteam/promptfooconfig.yaml`, `redteam/autopilot_provider.py` - injection cases for the planner
- Server-side checks the suite cannot do from the Mac: `deploy/SECURITY.md` "On the server".
