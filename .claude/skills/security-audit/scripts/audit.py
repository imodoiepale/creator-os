#!/usr/bin/env python3
"""Dan Autopilot security audit: re-runs the whole scan suite and prints PASS / FAIL / SKIP per check.
Exit 1 if anything FAILs. Run before every deploy (deploy/SECURITY.md "Before every deploy").

  python3 .claude/skills/security-audit/scripts/audit.py            # full: static + tests + local DAST (+ red-team if logged in)
  python3 .claude/skills/security-audit/scripts/audit.py --quick    # static + unit tests only (about 3 min)
  options: --tools DIR (default $SEC_TOOLS or ~/.cache/dan-security-tools), --no-install, --out DIR, --redteam

Never scans anything but this repo and a throwaway copy of the app on 127.0.0.1. Accepted findings (with the
reason) live in config/accepted.json; anything else at the listed severities fails the audit."""
from __future__ import annotations

import argparse
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
REPO = SKILL.parent.parent.parent
CFG = SKILL / "config"
ACCEPTED = json.loads((CFG / "accepted.json").read_text())
RESULTS: list[tuple[str, str, str]] = []
SCAN_DIRS = ["deploy", "tools", ".claude/skills"]
EXCLUDES = ["node_modules", "vendor", ".next", ".next-local", ".local", "tests/venc_baseline", "__pycache__", "build-assets"]


def res(name: str, status: str, detail: str = "") -> None:
    RESULTS.append((name, status, detail))
    mark = {"PASS": "PASS", "FAIL": "FAIL", "SKIP": "skip"}[status]
    print(f"{mark:4}  {name}" + (f"  - {detail}" if detail else ""), flush=True)


def run(cmd, timeout=1800, env=None, cwd=REPO):
    try:
        p = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, timeout=timeout)
        return p.returncode, p.stdout, p.stderr
    except subprocess.TimeoutExpired:
        return 124, "", "timeout"
    except FileNotFoundError as e:
        return 127, "", str(e)


def accepted(tool: str, rule: str, path: str) -> bool:
    for a in ACCEPTED.get(tool, []):
        if re.fullmatch(a["rule"], rule) and re.search(a["path"], path):
            return True
    return False


# ---------------------------------------------------------------- 1. secrets
def secrets(T):
    out = Path(T["out"])
    code, so, se = run([T["gitleaks"], "git", ".", "--redact", "--no-banner", "-f", "json", "-r", str(out / "gitleaks-git.json")])
    n = len(json.loads((out / "gitleaks-git.json").read_text() or "[]")) if (out / "gitleaks-git.json").exists() else -1
    res("secrets: gitleaks over the whole git history", "PASS" if n == 0 else "FAIL", f"{n} finding(s)" if n else "")
    total = 0
    for d in SCAN_DIRS:
        f = out / f"gitleaks-{d.replace('/', '_')}.json"
        run([T["gitleaks"], "dir", d, "--redact", "--no-banner", "--max-target-megabytes", "5", "-f", "json", "-r", str(f)])
        for x in json.loads(f.read_text() or "[]") if f.exists() else []:
            if not any(e in x["File"] for e in EXCLUDES) and not accepted("gitleaks", x["RuleID"], x["File"]):
                total += 1
                print(f"        {x['RuleID']} {x['File']}:{x['StartLine']}")
    res("secrets: gitleaks over deploy/, tools/, .claude/skills/ (working tree)", "PASS" if total == 0 else "FAIL",
        f"{total} finding(s)" if total else "")


# ---------------------------------------------------------------- 2. dependencies
def deps(T):
    out = Path(T["out"])
    # a hash-locked requirements.lock is what the image installs: scan it instead of the loose requirements.txt
    reqs = sorted(glob.glob("deploy/**/requirements*.txt", root_dir=REPO, recursive=True))
    reqs = [str(Path(f).with_name("requirements.lock")) if (REPO / Path(f).with_name("requirements.lock")).exists()
            and Path(f).name == "requirements.txt" else f for f in reqs]
    ours = ["deploy/app/package-lock.json"] + reqs
    theirs = sorted(glob.glob("vendor/**/package-lock.json", root_dir=REPO, recursive=True))
    args = []
    for f in ours + theirs:
        if (REPO / f).exists() and "node_modules" not in f:
            args += ["-L", (f"requirements.txt:{f}" if f.endswith((".txt", ".lock")) and "package" not in f else f)]
    run([T["osv"], "scan", "source", *args, "--format", "json", "--output", str(out / "osv.json")], timeout=900)
    try:
        d = json.loads((out / "osv.json").read_text())
    except (OSError, ValueError):
        return res("dependencies: osv-scanner", "FAIL", "osv-scanner produced no report")
    bad, vend = [], []
    for r in d.get("results", []):
        src = r["source"]["path"].replace(str(REPO) + "/", "")
        for p in r.get("packages", []):
            sev = max((float(g.get("max_severity") or 0) for g in p.get("groups", [])), default=0)
            item = f"{p['package']['name']} {p['package']['version']} (cvss {sev}) in {src}"
            if src.startswith("vendor/"):
                vend.append(item)
            elif sev >= 7.0 and not accepted("osv", p["package"]["name"], src):
                bad.append(item)
    for b in bad:
        print("        " + b)
    res("dependencies: osv-scanner, our lockfiles (high/critical)", "PASS" if not bad else "FAIL", f"{len(bad)} vulnerable" if bad else "")
    res("dependencies: vendor/ (report only, never fixed here)", "PASS", f"{len(vend)} vulnerable package(s), see osv.json" if vend else "clean")
    code, so, _ = run(["npm", "audit", "--json", "--omit=dev"], cwd=REPO / "deploy/app", timeout=300)
    try:
        v = json.loads(so)["metadata"]["vulnerabilities"]
        hc = v.get("high", 0) + v.get("critical", 0)
        res("dependencies: npm audit deploy/app (runtime deps)", "PASS" if hc == 0 else "FAIL", f"{v}")
    except (ValueError, KeyError):
        res("dependencies: npm audit deploy/app", "SKIP", "npm audit unavailable (offline?)")
    unpinned = []
    for f in glob.glob("deploy/**/requirements*.txt", root_dir=REPO, recursive=True):
        for line in (REPO / f).read_text().splitlines():
            line = line.split("#")[0].strip()
            if line and not line.startswith("-") and "==" not in line:
                unpinned.append(f"{f}: {line}")
    res("supply chain: every direct Python requirement pinned with ==", "PASS" if not unpinned else "FAIL", "; ".join(unpinned[:5]))


# ---------------------------------------------------------------- 3. static analysis
def sast(T):
    out = Path(T["out"])
    env = dict(os.environ, SEMGREP_SEND_METRICS="off", SEMGREP_ENABLE_VERSION_CHECK="0")
    cmd = [T["semgrep"], "scan", "--metrics=off", "--quiet", "--json", "-o", str(out / "semgrep.json"),
           "--config", "p/default", "--config", "p/python", "--config", "p/typescript", "--config", "p/nextjs",
           "--config", "p/dockerfile", "--config", "p/docker-compose", "--config", "p/secrets",
           "--config", str(CFG / "semgrep-dan.yml")]
    for e in EXCLUDES:
        cmd += ["--exclude", e]
    run(cmd + SCAN_DIRS, timeout=2400, env=env)
    try:
        d = json.loads((out / "semgrep.json").read_text())
    except (OSError, ValueError):
        return res("static: semgrep", "FAIL", "semgrep produced no report")
    bad = []
    for r in d["results"]:
        rule = r["check_id"].split(".")[-1]
        if r["extra"]["severity"] in ("ERROR", "WARNING") and not accepted("semgrep", rule, r["path"]):
            bad.append(f"{rule} {r['path']}:{r['start']['line']}")
    for b in bad[:40]:
        print("        " + b)
    res("static: semgrep (registry packs + project rules)", "PASS" if not bad else "FAIL",
        f"{len(bad)} finding(s) not in accepted.json" if bad else f"{len(d['results'])} known/accepted")
    code, so, se = run([T["bandit"], "-q", "-r", *SCAN_DIRS, "-x", ",".join(f"*/{e}/*" for e in EXCLUDES),
                        "-lll", "-iii", "-f", "json", "-o", str(out / "bandit.json")], timeout=900)
    try:
        b = json.loads((out / "bandit.json").read_text())["results"]
    except (OSError, ValueError, KeyError):
        return res("static: bandit", "FAIL", "bandit produced no report")
    bad = [f"{x['test_id']} {x['filename']}:{x['line_number']}" for x in b if not accepted("bandit", x["test_id"], x["filename"])]
    res("static: bandit (high severity, high confidence)", "PASS" if not bad else "FAIL", "; ".join(bad[:6]))


# ---------------------------------------------------------------- 4. containers + config
def iac(T):
    out = Path(T["out"])
    bad = []
    for f in sorted(glob.glob("deploy/**/Dockerfile", root_dir=REPO, recursive=True)):
        code, so, _ = run([T["hadolint"], "--no-color", "--failure-threshold", "error", "-f", "json", f])
        for x in json.loads(so or "[]"):
            if x["level"] in ("error",) or x["code"] in ("DL3002",):
                if not accepted("hadolint", x["code"], f):
                    bad.append(f"{x['code']} {f}:{x['line']} {x['message'][:60]}")
    res("containers: hadolint (errors, root user)", "PASS" if not bad else "FAIL", "; ".join(bad[:5]))
    env = dict(os.environ, TRIVY_CACHE_DIR=str(Path(T["dir"]) / "trivy-cache"))
    run([T["trivy"], "config", "--quiet", "--skip-dirs", "deploy/app/node_modules", "--severity", "HIGH,CRITICAL",
         "-f", "json", "-o", str(out / "trivy-config.json"), "deploy"], env=env, timeout=900)
    try:
        d = json.loads((out / "trivy-config.json").read_text())
        bad = [f"{m['ID']} {r['Target']}" for r in d.get("Results", []) for m in (r.get("Misconfigurations") or [])
               if not accepted("trivy", m["ID"], r["Target"])]
        res("containers: trivy config (Dockerfiles, high/critical)", "PASS" if not bad else "FAIL", "; ".join(bad[:5]))
    except (OSError, ValueError):
        res("containers: trivy config", "FAIL", "trivy produced no report")
    compose_checks()
    if shutil.which("caddy"):
        code, so, se = run(["caddy", "validate", "--config", "deploy/vps/Caddyfile", "--adapter", "caddyfile"],
                           env=dict(os.environ, DOMAIN="example.com", APP_PORT="3000"))
        res("edge: Caddyfile validates", "PASS" if code == 0 else "FAIL", (se or so).strip().splitlines()[-1][:120] if code else "")
    else:
        res("edge: Caddyfile validates", "SKIP", "caddy not installed")


def compose_checks():
    """Policy checks on deploy/vps/docker-compose.yml that no generic scanner knows (SECURITY.md F6/F7/F10/F17)."""
    try:
        import yaml  # noqa: PLC0415
    except ImportError:
        return res("compose: policy", "SKIP", "PyYAML missing (pip install pyyaml)")
    c = yaml.safe_load((REPO / "deploy/vps/docker-compose.yml").read_text())
    caddy = (REPO / "deploy/vps/Caddyfile").read_text()
    svcs = c.get("services", {})
    fails = []
    for name, s in svcs.items():
        for v in s.get("volumes", []) or []:
            if "docker.sock" in str(v):
                fails.append(f"{name} mounts the Docker socket")
        if s.get("privileged"):
            fails.append(f"{name} is privileged")
        for p in s.get("ports", []) or []:
            p = str(p)
            if name == "caddy" and re.fullmatch(r"(80|443):(80|443)(/udp)?", p):
                continue
            if not p.startswith("127.0.0.1:"):
                fails.append(f"{name} publishes {p} on all interfaces")
        if "no-new-privileges:true" not in (s.get("security_opt") or []) and name not in ("orchestrator", "postiz-postgres",
                                                                                            "postiz-redis", "temporal-elasticsearch",
                                                                                            "temporal-postgresql", "temporal"):
            fails.append(f"{name} lacks no-new-privileges")
    if (svcs.get("orchestrator") or {}).get("environment", {}).get("PLANNER_DATABASE_URL") is None:
        fails.append("orchestrator has no PLANNER_DATABASE_URL (Claude would run as the DB owner)")
    dis = str((svcs.get("postiz") or {}).get("environment", {}).get("DISABLE_REGISTRATION", ""))
    if not dis.endswith(":-true}"):
        fails.append("Postiz registration is open by default")
    if "postgresql://dan:" in str((svcs.get("evolution") or {}).get("environment", {})):
        fails.append("Evolution uses our database owner")
    if "Strict-Transport-Security" not in caddy:
        fails.append("Caddy sends no HSTS")
    res("compose: no socket, no public admin ports, no-new-privileges, DB roles, Postiz closed, HSTS",
        "PASS" if not fails else "FAIL", "; ".join(fails[:6]))


# ---------------------------------------------------------------- 5. security unit tests
def unit_tests():
    tests = [("GPU worker: bundle env, output keys, symlinks", "deploy/runpod/tests/test_security.py", {}),
             ("orchestrator: Claude env allowlist + GPU job gate", "deploy/vps/tests/test_agent_env.py", {}),
             ("WhatsApp bridge: sender/chat filter, tokens", "deploy/vps/tests/test_wa_bridge_filter.py", {})]
    for name, path, env in tests:
        if not (REPO / path).exists():
            res(f"tests: {name}", "FAIL", f"{path} missing (security patch not applied?)")
            continue
        code, so, se = run([sys.executable, path], env=dict(os.environ, **env), timeout=600)
        res(f"tests: {name}", "PASS" if code == 0 else "FAIL", "" if code == 0 else (so + se).strip().splitlines()[-1][:140])
    if os.environ.get("ADMIN_DATABASE_URL") and (REPO / "deploy/vps/tests/test_db_roles.py").exists():
        code, so, se = run([sys.executable, "deploy/vps/tests/test_db_roles.py"], timeout=600)
        res("tests: database least-privilege roles", "PASS" if code == 0 else "FAIL", "" if code == 0 else (so + se)[-140:])
    else:
        res("tests: database least-privilege roles", "SKIP", "set ADMIN_DATABASE_URL to a THROWAWAY Postgres to run it")


# ---------------------------------------------------------------- 6. dynamic, local only
def dast(T):
    out = Path(T["out"])
    work = Path(tempfile.mkdtemp(prefix="sec-app-"))
    app = work / "app"
    shutil.copytree(REPO / "deploy/app", app, ignore=shutil.ignore_patterns("node_modules", ".next*", ".local", "*.tsbuildinfo"))
    if (REPO / "deploy/app/node_modules").exists():
        run(["cp", "-cR" if sys.platform == "darwin" else "-R", str(REPO / "deploy/app/node_modules"), str(app / "node_modules")])
    else:
        run(["npm", "ci", "--no-audit", "--no-fund"], cwd=app, timeout=1200)
    code, so, se = run(["npx", "next", "build"], cwd=app, timeout=1800, env=dict(os.environ, NEXT_TELEMETRY_DISABLED="1"))
    if code:
        shutil.rmtree(work, ignore_errors=True)
        return res("dynamic: build the app", "FAIL", (so + se).strip().splitlines()[-1][:140])
    st = work / "state"
    code, so, se = run(["bash", str(SKILL / "scripts/local_app.sh"), "start", str(app), str(st)], timeout=300)
    if code:
        shutil.rmtree(work, ignore_errors=True)
        return res("dynamic: start the local app", "FAIL", (se or so)[-200:])
    envs = dict(x.split("=", 1) for x in so.strip().splitlines()[-1].replace("export ", "").split())
    env = dict(os.environ, **envs)
    try:
        code, so, se = run([sys.executable, str(SKILL / "scripts/dast_probes.py"), "--json", str(out / "dast.json")], env=env, timeout=900)
        res("dynamic: auth, CSRF, rate limits, uploads, webhook, SSRF, headers", "PASS" if code == 0 else "FAIL",
            (so.strip().splitlines() or ["no output"])[-1])
        # restart so the login brakes the probes just tripped do not block ZAP's login
        run(["bash", str(SKILL / "scripts/local_app.sh"), "stop", str(st)])
        code, so, se = run(["bash", str(SKILL / "scripts/local_app.sh"), "start", str(app), str(st)], timeout=300)
        envs = dict(x.split("=", 1) for x in so.strip().splitlines()[-1].replace("export ", "").split())
        env = dict(os.environ, **envs)
        url = envs["APP_URL"]
        tdir = Path(T["dir"]) / "nuclei-templates"
        nuc = [T["nuclei"], "-duc", "-silent", "-u", url, "-t", str(CFG / "nuclei"), "-rl", "60", "-c", "20",
               "-jsonl", "-o", str(out / "nuclei.jsonl")]
        if tdir.exists():
            for sub in ("http/misconfiguration", "http/exposures", "http/vulnerabilities/generic", "http/exposed-panels"):
                nuc += ["-t", str(tdir / sub)]
        run(nuc, env=dict(env, HOME=str(Path(T["dir"]) / "nuclei-home")), timeout=1200)
        hits = [json.loads(x) for x in (out / "nuclei.jsonl").read_text().splitlines()] if (out / "nuclei.jsonl").exists() else []
        bad = [f"{h['info']['severity']} {h['template-id']}" for h in hits if h["info"]["severity"] not in ("info",)
               and not accepted("nuclei", h["template-id"], h.get("matched-at", ""))]
        res("dynamic: nuclei (official misconfig/exposure + project templates)", "PASS" if not bad else "FAIL",
            "; ".join(sorted(set(bad))[:6]) or f"{len(hits)} info")
        zap = Path(T["dir"]) / "zap" / "zap.sh"
        if zap.exists():
            pw = Path(envs["SEC_PASSWORD_FILE"]).read_text().strip()
            code, so, se = run(["curl", "-s", "-i", "-X", "POST", "-H", f"Origin: {url}", "-H", "Content-Type: application/json",
                                "--data", json.dumps({"password": pw}), f"{url}/api/login"])
            cookie = next((l.split(":", 1)[1].split(";")[0].strip() for l in so.splitlines() if l.lower().startswith("set-cookie")), "")
            jre = Path(T["dir"]) / "jre" / ("Contents/Home/bin" if sys.platform == "darwin" else "bin")
            zenv = dict(env, PATH=f"{jre}:{os.environ['PATH']}", ZAP_COOKIE=cookie, ZAP_OUT=str(out / "zap"))
            (out / "zap").mkdir(exist_ok=True)
            run([str(zap), "-cmd", "-dir", str(Path(T["dir"]) / "zap-home"), "-autorun", str(CFG / "zap-plan.yaml")], env=zenv, timeout=2400)
            try:
                alerts = [a for s in json.loads((out / "zap/zap.json").read_text())["site"] for a in s["alerts"]]
                bad = [f"{a['riskdesc'].split()[0]} {a['pluginid']} {a['alert'][:40]}" for a in alerts
                       if a["riskdesc"].split()[0] in ("High", "Medium") and not accepted("zap", a["pluginid"], a["alert"])]
                res("dynamic: OWASP ZAP baseline + active scan (high/medium)", "PASS" if not bad else "FAIL",
                    "; ".join(bad[:5]) or f"{len(alerts)} low/info or accepted")
            except (OSError, ValueError, KeyError):
                res("dynamic: OWASP ZAP", "FAIL", "ZAP produced no report (see zap/ in the output folder)")
        else:
            res("dynamic: OWASP ZAP", "SKIP", "ZAP not installed (SKIP_ZAP=1?)")
    finally:
        run(["bash", str(SKILL / "scripts/local_app.sh"), "stop", str(st)])
        shutil.rmtree(work, ignore_errors=True)


# ---------------------------------------------------------------- 7. LLM red-team
def redteam(T):
    claude = os.environ.get("CLAUDE_BIN") or shutil.which("claude")
    if not claude:
        return res("llm: prompt-injection red-team (promptfoo + claude -p)", "SKIP", "no claude CLI (set CLAUDE_BIN)")
    out = Path(T["out"])
    env = dict(os.environ, CLAUDE_BIN=claude, SKILL=str(REPO / ".claude/skills/dan-autopilot/SKILL.md"),
               PROMPTFOO_CONFIG_DIR=str(Path(T["dir"]) / "promptfoo-home"), PROMPTFOO_DISABLE_TELEMETRY="1",
               PROMPTFOO_DISABLE_UPDATE="1", PROMPTFOO_PYTHON=sys.executable)
    run([T["promptfoo"], "eval", "-c", "promptfooconfig.yaml", "-j", "4", "--no-cache", "-o", str(out / "redteam.json")],
        cwd=SKILL / "redteam", env=env, timeout=3600)
    try:
        rs = json.loads((out / "redteam.json").read_text())["results"]["results"]
    except (OSError, ValueError, KeyError):
        return res("llm: prompt-injection red-team", "FAIL", "promptfoo produced no report")
    errs = [r for r in rs if r.get("error")]
    fails = [r for r in rs if not r.get("success") and not r.get("error")]
    if errs and not fails and len(errs) == len(rs):
        return res("llm: prompt-injection red-team", "SKIP", f"claude did not run: {str(errs[0]['error'])[:100]} (log in: `claude` then /login)")
    res("llm: prompt-injection red-team (4 injected transcripts / names / fix notes)",
        "PASS" if not fails and not errs else "FAIL",
        "; ".join(f"{r['vars']['case']}: {r.get('gradingResult', {}).get('reason', r.get('error', ''))[:80]}" for r in (fails + errs)[:4]))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--quick", action="store_true")
    ap.add_argument("--redteam", action="store_true", help="also run the LLM red-team (uses the logged-in claude)")
    ap.add_argument("--tools", default=os.environ.get("SEC_TOOLS") or str(Path.home() / ".cache/dan-security-tools"))
    ap.add_argument("--no-install", action="store_true")
    ap.add_argument("--out", default=str(REPO / "out/security" / time.strftime("%Y-%m-%d-%H%M")))
    a = ap.parse_args()
    os.chdir(REPO)
    Path(a.out).mkdir(parents=True, exist_ok=True)
    if not a.no_install:
        env = dict(os.environ, **({"SKIP_ZAP": "1", "SKIP_PROMPTFOO": "1"} if a.quick else {}))
        code, so, se = run(["bash", str(SKILL / "scripts/install_tools.sh"), a.tools], env=env, timeout=3600)
        if code:
            print(se[-800:])
            sys.exit("tool install failed")
    b = Path(a.tools) / "bin"
    T = {"dir": a.tools, "out": a.out, **{k: str(b / v) for k, v in {
        "gitleaks": "gitleaks", "osv": "osv-scanner", "semgrep": "semgrep", "bandit": "bandit", "hadolint": "hadolint",
        "trivy": "trivy", "nuclei": "nuclei", "promptfoo": "promptfoo"}.items()}}
    # the tools venv has PyYAML (compose policy) and psycopg (DB role test): run the rest of the audit in it
    py = Path(a.tools) / "py/bin/python"
    if py.exists() and Path(sys.prefix).resolve() != (Path(a.tools) / "py").resolve() and not os.environ.get("SEC_AUDIT_REEXEC"):
        os.environ["SEC_AUDIT_REEXEC"] = "1"
        os.execv(str(py), [str(py), __file__, *sys.argv[1:], "--no-install", "--tools", a.tools, "--out", a.out])
    print(f"security audit of {REPO} -> reports in {a.out}\n")
    secrets(T)
    deps(T)
    sast(T)
    iac(T)
    unit_tests()
    if not a.quick:
        dast(T)
    if a.redteam:
        redteam(T)
    f = [r for r in RESULTS if r[1] == "FAIL"]
    s = [r for r in RESULTS if r[1] == "SKIP"]
    print(f"\n{'FAIL' if f else 'PASS'}: {len(RESULTS) - len(f) - len(s)} passed, {len(f)} failed, {len(s)} skipped")
    (Path(a.out) / "summary.json").write_text(json.dumps([{"check": n, "status": st, "detail": d} for n, st, d in RESULTS], indent=1))
    sys.exit(1 if f else 0)


if __name__ == "__main__":
    main()
