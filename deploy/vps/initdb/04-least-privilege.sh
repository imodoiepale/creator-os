#!/bin/bash
# Least-privilege database roles (deploy/SECURITY.md F7). Runs once on an empty volume after 01-03; on an
# existing database run it by hand (safe to re-run, it only (re)grants and sets passwords):
#   docker compose exec postgres bash /docker-entrypoint-initdb.d/04-least-privilege.sh
#
#   dan          owner (schema, migrations) - the orchestrator's own loop only
#   dan_app      swipe app: read/write the content tables, no DDL
#   dan_watcher  Drive watcher: sources + autopilot_state only
#   dan_planner  Claude (claude -p): reads everything it plans from, writes pieces/jobs/sources.kind;
#                cannot touch feedback, conversions, metrics, or drop/alter anything
#   hermes_ro    (02-roles.sh) read only
#   evolution    owns only the evolution database (WhatsApp gateway), not ours
set -euo pipefail
: "${APP_DB_PASSWORD:?}" "${WATCHER_DB_PASSWORD:?}" "${PLANNER_DB_PASSWORD:?}" "${EVOLUTION_DB_PASSWORD:?}"
DB=${POSTGRES_DB:-dan}
psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-dan}" --dbname "$DB" \
     -v app="$APP_DB_PASSWORD" -v watcher="$WATCHER_DB_PASSWORD" -v planner="$PLANNER_DB_PASSWORD" \
     -v evo="$EVOLUTION_DB_PASSWORD" -v db="$DB" <<'SQL'
-- tables the watcher/orchestrator used to create on the fly: create them here as the owner
CREATE TABLE IF NOT EXISTS autopilot_state (
  key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());

SELECT format('CREATE ROLE %I LOGIN', r) FROM unnest(ARRAY['dan_app','dan_watcher','dan_planner','evolution']) r
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) \gexec
ALTER ROLE dan_app     LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app';
ALTER ROLE dan_watcher LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'watcher';
ALTER ROLE dan_planner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'planner';
ALTER ROLE evolution   LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'evo';
ALTER ROLE dan_planner SET statement_timeout = '60s';

REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO dan_app, dan_watcher, dan_planner, hermes_ro;
GRANT USAGE ON SCHEMA public TO dan_app, dan_watcher, dan_planner;

-- app: every content table, no DDL, no TRUNCATE
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO dan_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO dan_app;

-- watcher: the intake only
GRANT SELECT, INSERT, UPDATE ON sources, autopilot_state TO dan_watcher;

-- planner (Claude): read what it plans from, write only what a plan/refix writes
GRANT SELECT ON sources, pieces, jobs, feedback, brand_slots, platform_caps, autopilot_state TO dan_planner;
GRANT INSERT, UPDATE ON pieces TO dan_planner;
GRANT INSERT, UPDATE, DELETE ON jobs TO dan_planner;   -- the helper replaces its own queued tts jobs
GRANT UPDATE (kind, status, error, updated_at) ON sources TO dan_planner;

-- lessons loop: the app and the wa-bridge (both log in as dan_app) propose/approve/reject; the planner reads
-- and may mark its own lesson run. The orchestrator (owner) commits. No DELETE: rejected proposals are kept.
REVOKE DELETE ON lesson_proposals FROM dan_app;
GRANT SELECT, INSERT, UPDATE ON lesson_proposals TO dan_app;
GRANT USAGE, SELECT ON SEQUENCE lesson_proposals_id_seq TO dan_app;
GRANT SELECT, UPDATE ON lesson_proposals TO dan_planner;

-- P7 security tables: the app (and the wa-bridge, same role) only appends to the audit log and reads host events
REVOKE UPDATE, DELETE ON audit_log FROM dan_app;
GRANT SELECT, INSERT ON audit_log TO dan_app;
GRANT USAGE, SELECT ON SEQUENCE audit_log_id_seq TO dan_app;
GRANT SELECT, INSERT, UPDATE ON sessions TO dan_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON app_users, team_members TO dan_app;
GRANT SELECT, INSERT, DELETE ON rate_limits TO dan_app;
REVOKE INSERT, UPDATE, DELETE ON security_events FROM dan_app;
GRANT SELECT ON security_events TO dan_app;
GRANT SELECT ON audit_log, security_events TO hermes_ro;

-- new tables later: the owner's default privileges keep the app working; planner/watcher stay explicit
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO dan_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO dan_app;
SQL

# Evolution gets its own database owner instead of our superuser
psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-dan}" --dbname "$DB" <<'SQL'
SELECT 'CREATE DATABASE evolution' WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'evolution') \gexec
ALTER DATABASE evolution OWNER TO evolution;
REVOKE ALL ON DATABASE evolution FROM PUBLIC;
GRANT CONNECT ON DATABASE evolution TO evolution;
SQL
psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-dan}" --dbname evolution -c "ALTER SCHEMA public OWNER TO evolution"
echo "least-privilege roles ready"
