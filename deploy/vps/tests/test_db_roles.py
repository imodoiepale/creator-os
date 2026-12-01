#!/usr/bin/env python3
"""deploy/SECURITY.md F7: the least-privilege roles do what they promise. Needs a throwaway Postgres superuser URL
(the e2e test's pgserver works):  ADMIN_DATABASE_URL=postgresql://postgres@/postgres?host=... python3 test_db_roles.py
Applies schema.sql + initdb/02 + initdb/04 to a fresh database `dan` (throwaway server only!), then checks each role."""
import os
import shutil
import subprocess
import sys
from pathlib import Path

import psycopg

HERE = Path(__file__).resolve().parent
VPS, DEPLOY = HERE.parent, HERE.parent.parent
ADMIN = os.environ["ADMIN_DATABASE_URL"]
info = psycopg.conninfo.conninfo_to_dict(ADMIN)
fails = []


def check(name, ok):
    print(("PASS  " if ok else "FAIL  ") + name)
    if not ok:
        fails.append(name)


with psycopg.connect(ADMIN, autocommit=True) as c:
    c.execute("DROP DATABASE IF EXISTS dan")
    c.execute("DROP DATABASE IF EXISTS evolution")
    for r in ("dan_app", "dan_watcher", "dan_planner", "hermes_ro", "evolution"):
        c.execute(f"DROP OWNED BY {r} CASCADE") if c.execute("SELECT 1 FROM pg_roles WHERE rolname=%s", (r,)).fetchone() else None
        c.execute(f"DROP ROLE IF EXISTS {r}")
    c.execute("CREATE DATABASE dan")
db_url = psycopg.conninfo.make_conninfo(ADMIN, dbname="dan")
with psycopg.connect(db_url, autocommit=True) as c:
    c.execute((DEPLOY / "schema.sql").read_text())

psql = shutil.which("psql") or os.environ.get("PSQL")
env = dict(os.environ, POSTGRES_USER=info.get("user", "postgres"), POSTGRES_DB="dan", HERMES_DB_PASSWORD="h",
           APP_DB_PASSWORD="a", WATCHER_DB_PASSWORD="w", PLANNER_DB_PASSWORD="p", EVOLUTION_DB_PASSWORD="e",
           PGHOST=info.get("host", ""), PGPORT=str(info.get("port", "5432")), PATH=os.path.dirname(psql) + ":" + os.environ["PATH"])
for script in ("02-roles.sh", "04-least-privilege.sh", "04-least-privilege.sh"):   # twice: re-runnable
    r = subprocess.run(["bash", str(VPS / "initdb" / script)], env=env, capture_output=True, text=True)
    check(f"{script} runs", r.returncode == 0)
    if r.returncode:
        print(r.stdout[-500:], r.stderr[-800:])
        sys.exit(1)


def can(role, pw, sql, db="dan"):
    url = psycopg.conninfo.make_conninfo(ADMIN, dbname=db, user=role, password=pw)
    try:
        with psycopg.connect(url, autocommit=True) as c:
            c.execute(sql)
        return True
    except psycopg.Error:
        return False


sid = "00000000-0000-0000-0000-0000000000aa"
with psycopg.connect(db_url, autocommit=True) as c:
    c.execute("INSERT INTO sources (id, drive_file_id, title, status) VALUES (%s, 'roles-test', 't', 'new')", (sid,))

check("planner can read sources and pieces", can("dan_planner", "p", "SELECT * FROM sources, pieces LIMIT 1"))
check("planner can insert a piece", can("dan_planner", "p", f"INSERT INTO pieces (source_id, format, recipe, title) VALUES ('{sid}','9x16','dan-shorts-chop','x')"))
check("planner cannot delete pieces", not can("dan_planner", "p", "DELETE FROM pieces"))
check("planner cannot read conversions", not can("dan_planner", "p", "SELECT * FROM conversions"))
check("planner cannot write feedback (Dan's taste)", not can("dan_planner", "p", f"INSERT INTO feedback (piece_id, action) SELECT id, 'approve' FROM pieces LIMIT 1"))
check("planner cannot rename a source", not can("dan_planner", "p", f"UPDATE sources SET title='x' WHERE id='{sid}'"))
check("planner cannot create or drop tables", not can("dan_planner", "p", "CREATE TABLE x (a int)") and not can("dan_planner", "p", "DROP TABLE pieces"))
check("planner cannot read another database", not can("dan_planner", "p", "SELECT 1", db="evolution"))
check("app can approve (update) and delete drafts", can("dan_app", "a", "UPDATE pieces SET status=status") and can("dan_app", "a", "DELETE FROM pieces WHERE false"))
check("app cannot drop or truncate", not can("dan_app", "a", "DROP TABLE feedback") and not can("dan_app", "a", "TRUNCATE pieces"))
check("app can propose and decide lessons", can("dan_app", "a", "INSERT INTO lesson_proposals (brand, text, source) VALUES ('dan','x','app')")
      and can("dan_app", "a", "UPDATE lesson_proposals SET status='approved'"))
check("app cannot delete lesson proposals", not can("dan_app", "a", "DELETE FROM lesson_proposals"))
check("planner can read lessons, not insert", can("dan_planner", "p", "SELECT * FROM lesson_proposals")
      and not can("dan_planner", "p", "INSERT INTO lesson_proposals (brand, text, source) VALUES ('dan','x','app')"))
check("watcher can write sources + state only", can("dan_watcher", "w", "INSERT INTO autopilot_state VALUES ('k','v') ON CONFLICT (key) DO UPDATE SET value='v'")
      and not can("dan_watcher", "w", "SELECT * FROM pieces"))
check("hermes_ro is read only", can("hermes_ro", "h", "SELECT * FROM pieces") and not can("hermes_ro", "h", "UPDATE pieces SET title=title"))
check("evolution owns its own database", can("evolution", "e", "CREATE TABLE IF NOT EXISTS t (a int)", db="evolution"))
check("evolution cannot read ours", not can("evolution", "e", "SELECT 1", db="dan"))
print(f"\n{'FAIL' if fails else 'PASS'}: {len(fails)} failed")
sys.exit(1 if fails else 0)
