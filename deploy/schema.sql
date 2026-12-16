-- Dan Autopilot database. Postgres 16. See deploy/CONTRACTS.md.
-- gen_random_uuid() is built into Postgres 13+, so no extension is needed.

CREATE TABLE IF NOT EXISTS sources (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drive_file_id text UNIQUE NOT NULL,
  title         text NOT NULL,
  kind          text,            -- vlog360 | interview | meditation | talk | book_doc | broll
  duration_s    numeric,
  r2_key        text,
  status        text NOT NULL DEFAULT 'new',  -- new | downloading | transcribing | planning | rendering | done | failed
  error         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pieces (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id        uuid NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  format           text NOT NULL CHECK (format IN ('9x16','16x9')),
  recipe           text NOT NULL,   -- skill that made it, e.g. dan-shorts-chop
  title            text,
  hook             text,            -- first line on screen / spoken hook
  caption          text,            -- post text
  hashtags         text[] DEFAULT '{}',
  duration_s       numeric,
  video_key        text,            -- R2 key
  thumb_key        text,
  qa               jsonb,
  status           text NOT NULL DEFAULT 'planned'
                   CHECK (status IN ('planned','rendering','qa_failed','ready','approved',
                                     'scheduled','posted','rejected','fix_requested')),
  platforms        text[] DEFAULT '{}',   -- youtube | instagram | tiktok
  scheduled_at     timestamptz,
  postiz_post_ids  jsonb,
  reject_reason    text,
  fix_note         text,
  attempts         int NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pieces_feed ON pieces (status, format, created_at DESC);

-- Carousels (Instagram/TikTok, 1080x1350). Re-runnable on an existing database.
ALTER TABLE pieces DROP CONSTRAINT IF EXISTS pieces_format_check;
ALTER TABLE pieces ADD CONSTRAINT pieces_format_check CHECK (format IN ('9x16','16x9','4x5'));
-- slides: {"storyline": "...", "slides": [{"n":1,"text":"...","layout":"...",
--          "storyblocks_id":"...","png_key":"pieces/<id>/slide-1.png"}]}
ALTER TABLE pieces ADD COLUMN IF NOT EXISTS slides jsonb;

CREATE TABLE IF NOT EXISTS jobs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        text NOT NULL CHECK (kind IN ('transcribe','plan','render','qa','refix','publish')),
  source_id   uuid REFERENCES sources(id) ON DELETE CASCADE,
  piece_id    uuid REFERENCES pieces(id) ON DELETE CASCADE,
  payload     jsonb NOT NULL DEFAULT '{}',   -- job.json for render jobs
  status      text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed')),
  runpod_id   text,
  result      jsonb,
  attempts    int NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS jobs_queue ON jobs (status, kind, created_at);

-- Taste: every reject reason and fix note, read by Claude before planning the next batch.
CREATE TABLE IF NOT EXISTS feedback (
  id         bigserial PRIMARY KEY,
  piece_id   uuid REFERENCES pieces(id) ON DELETE SET NULL,
  kind       text NOT NULL CHECK (kind IN ('reject','fix','approve')),
  note       text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Analytics: per-post numbers pulled from the platforms / Postiz.
CREATE TABLE IF NOT EXISTS post_metrics (
  id              bigserial PRIMARY KEY,
  piece_id        uuid NOT NULL REFERENCES pieces(id) ON DELETE CASCADE,
  platform        text NOT NULL,          -- youtube | instagram | tiktok
  postiz_post_id  text,
  metric          text NOT NULL,          -- views | likes | comments | shares | saves | watch_time_s | followers_gained
  value           numeric NOT NULL,
  captured_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS post_metrics_piece ON post_metrics (piece_id, platform, metric, captured_at DESC);

-- Analytics: account-level numbers per day.
CREATE TABLE IF NOT EXISTS account_metrics (
  id              bigserial PRIMARY KEY,
  platform        text NOT NULL,
  integration_id  text,                   -- Postiz integration id
  metric          text NOT NULL,          -- followers | reach | impressions | profile_views
  value           numeric NOT NULL,
  day             date NOT NULL,
  UNIQUE (platform, integration_id, metric, day)
);

-- Conversions: DepthMe installs/trials/paid and link clicks, from a signed webhook.
CREATE TABLE IF NOT EXISTS conversions (
  id          bigserial PRIMARY KEY,
  piece_id    uuid REFERENCES pieces(id) ON DELETE SET NULL,
  platform    text,
  event       text NOT NULL CHECK (event IN ('install','trial','paid','click')),
  value       numeric,
  utm         jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS conversions_piece ON conversions (piece_id, event, created_at DESC);

-- Two brands in one pipeline: Dan's personal channels and DepthMe. Re-runnable.
ALTER TABLE sources ADD COLUMN IF NOT EXISTS brand text NOT NULL DEFAULT 'dan';
ALTER TABLE pieces  ADD COLUMN IF NOT EXISTS brand text NOT NULL DEFAULT 'dan';
ALTER TABLE sources DROP CONSTRAINT IF EXISTS sources_brand_check;
-- brands are config (deploy/brands.json), validated by the app/autopilot; no hardcoded list here
ALTER TABLE pieces  DROP CONSTRAINT IF EXISTS pieces_brand_check;
ALTER TABLE sources ADD CONSTRAINT sources_brand_check CHECK (brand ~ '^[a-z0-9][a-z0-9-]{0,31}$');
ALTER TABLE pieces  ADD CONSTRAINT pieces_brand_check CHECK (brand ~ '^[a-z0-9][a-z0-9-]{0,31}$');
CREATE INDEX IF NOT EXISTS pieces_feed_brand ON pieces (brand, status, format, created_at DESC);
-- sources.status values: new (seen on Drive) | uploaded (file in R2, waiting for its transcribe job)
--   | transcribing | planning | rendering | done | failed

-- Drive is the permanent home of every final (see CONTRACTS "Storage and cost rules"). Re-runnable.
ALTER TABLE pieces  ADD COLUMN IF NOT EXISTS drive_file_id text;   -- the final video (or slide folder) on Drive
ALTER TABLE sources ADD COLUMN IF NOT EXISTS archive_drive_id text; -- app uploads copied to Drive

-- DepthMe 10-a-day (research/depthme/2026-11-20/REPORT.md "Contract changes needed"). Re-runnable.
-- A brand with a daily quota gets one sources row per day: kind 'daily', drive_file_id '<brand>-daily-<YYYY-MM-DD>',
-- no R2 original, status straight to 'planning'.
CREATE TABLE IF NOT EXISTS brand_slots (
  brand       text NOT NULL CHECK (brand IN ('dan','depthme')),
  slot        int  NOT NULL,
  local_time  time NOT NULL,
  tz          text NOT NULL DEFAULT 'Africa/Nairobi',
  format      text NOT NULL CHECK (format IN ('9x16','16x9','4x5')),
  recipe      text NOT NULL,
  platforms   text[] NOT NULL DEFAULT '{}',
  active      boolean NOT NULL DEFAULT true,
  PRIMARY KEY (brand, slot)
);
CREATE TABLE IF NOT EXISTS platform_caps (
  brand     text NOT NULL CHECK (brand IN ('dan','depthme')),
  platform  text NOT NULL,
  per_day   int  NOT NULL,
  PRIMARY KEY (brand, platform)
);
INSERT INTO platform_caps (brand, platform, per_day) VALUES
  ('depthme','tiktok',4), ('depthme','instagram',5), ('depthme','youtube',6)
ON CONFLICT DO NOTHING;
ALTER TABLE pieces ADD COLUMN IF NOT EXISTS slot int;
ALTER TABLE pieces ADD COLUMN IF NOT EXISTS meta jsonb;  -- {"slot","device","hook_pattern","trigger","guide"}
ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_kind_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_kind_check
  CHECK (kind IN ('transcribe','plan','render','qa','refix','publish','tts'));

-- Progress, ETA and the Drive backtrace archive (CONTRACTS "Progress, ETA and job archive"). Re-runnable.
-- stage_times: {"<stage>": "<timestamptz>"}; the latest time each stage was entered.
--   sources: queued | transcribing | planning | rendering | done | failed
--   pieces:  queued | rendering | qa | ready (| qa_failed)
ALTER TABLE sources ADD COLUMN IF NOT EXISTS stage_times jsonb NOT NULL DEFAULT '{}';
ALTER TABLE sources ADD COLUMN IF NOT EXISTS eta_at timestamptz;        -- when the whole batch should be ready
ALTER TABLE pieces  ADD COLUMN IF NOT EXISTS stage_times jsonb NOT NULL DEFAULT '{}';
ALTER TABLE pieces  ADD COLUMN IF NOT EXISTS eta_at timestamptz;        -- when this piece should be ready
ALTER TABLE jobs    ADD COLUMN IF NOT EXISTS started_at timestamptz;    -- sent to the GPU / Claude started
ALTER TABLE jobs    ADD COLUMN IF NOT EXISTS finished_at timestamptz;   -- done or failed
ALTER TABLE jobs    ADD COLUMN IF NOT EXISTS eta_at timestamptz;
ALTER TABLE jobs    ADD COLUMN IF NOT EXISTS archive_drive_id text;     -- Drive folder <brand>/<date> <source>/_jobs/<job_id>/
-- One row per source for the app's progress screen.
CREATE OR REPLACE VIEW autopilot_progress AS
SELECT s.id AS source_id, s.title, s.brand, s.kind, s.status, s.stage_times, s.eta_at, s.created_at,
       count(p.id)                                                    AS pieces_total,
       count(p.id) FILTER (WHERE p.status IN ('ready','approved','scheduled','posted','rejected')) AS pieces_ready,
       count(p.id) FILTER (WHERE p.status IN ('planned','rendering'))  AS pieces_in_progress,
       count(p.id) FILTER (WHERE p.status = 'qa_failed')               AS pieces_failed,
       max(p.eta_at) FILTER (WHERE p.status IN ('planned','rendering')) AS last_piece_eta
FROM sources s LEFT JOIN pieces p ON p.source_id = s.id
GROUP BY s.id;

-- James Epale (EPALE) as a third brand in the same stack (CONTRACTS "James: brand james"). Re-runnable.
-- brand ids are config (deploy/brands.json): sources/pieces keep the regex check above; same for the slot tables.
ALTER TABLE brand_slots   DROP CONSTRAINT IF EXISTS brand_slots_brand_check;
ALTER TABLE brand_slots   ADD CONSTRAINT brand_slots_brand_check   CHECK (brand ~ '^[a-z0-9][a-z0-9-]{0,31}$');
ALTER TABLE platform_caps DROP CONSTRAINT IF EXISTS platform_caps_brand_check;
ALTER TABLE platform_caps ADD CONSTRAINT platform_caps_brand_check CHECK (brand ~ '^[a-z0-9][a-z0-9-]{0,31}$');
-- A James session = a camera take + its screen recording, two sources rows paired by the orchestrator
-- (james-intake's pair.py). track: which recording; pair_id: the other row; pair: pair.json (lag_s, span, flags).
-- sources.status extra values for James: 'pairing' (waiting for its partner / being paired), 'paired' (a screen
-- recording attached to its camera row, never transcribed), 'unmatched' (pair.py refused: "Needs pairing" in the app).
ALTER TABLE sources ADD COLUMN IF NOT EXISTS track text;
ALTER TABLE sources DROP CONSTRAINT IF EXISTS sources_track_check;
ALTER TABLE sources ADD CONSTRAINT sources_track_check CHECK (track IS NULL OR track IN ('camera','screen','ugc'));
ALTER TABLE sources ADD COLUMN IF NOT EXISTS pair_id uuid REFERENCES sources(id) ON DELETE SET NULL;
ALTER TABLE sources ADD COLUMN IF NOT EXISTS pair jsonb;

-- Songs -> lyric videos (vps/orchestrator/songs.py, CONTRACTS "Songs"): kind 'song', track NULL, and
-- song = {title, artist, lyrics, templates[], image_id | image_key, length 'full'|'hook', lang, rights:true}.
ALTER TABLE sources ADD COLUMN IF NOT EXISTS song jsonb;

-- Lessons loop (library/lessons/README.md): "hermes lesson: <rule>" (WhatsApp), the app's Rules tab, or a fix
-- note repeated 3+ times -> a proposal; approve/reject; the orchestrator writes + commits approved ones. Re-runnable.
CREATE TABLE IF NOT EXISTS lesson_proposals (
  id          serial PRIMARY KEY,
  brand       text NOT NULL CHECK (brand ~ '^[a-z0-9][a-z0-9-]{0,31}$'),
  text        text NOT NULL,
  source      text NOT NULL CHECK (source IN ('whatsapp','telegram','app','auto')),
  status      text NOT NULL DEFAULT 'proposed'
              CHECK (status IN ('proposed','approved','rejected','committed','failed')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  decided_at  timestamptz,
  decided_by  text,
  commit_sha  text,
  lesson_file text,
  error       text
);
CREATE INDEX IF NOT EXISTS lesson_proposals_brand ON lesson_proposals (brand, status, created_at DESC);

-- P7 security (deploy/SECURITY-DASHBOARD.md). Re-runnable.
-- audit_log: what people and guards did in the app (append-only for the app role: no UPDATE/DELETE).
CREATE TABLE IF NOT EXISTS audit_log (
  id         bigserial PRIMARY KEY,
  at         timestamptz NOT NULL DEFAULT now(),
  actor      text,                       -- username, 'whatsapp:<number>', 'system'
  action     text NOT NULL,              -- login_ok, login_failed, logout, session_revoked, approve, settings, export, injection_blocked ...
  target     text,
  ip         text,
  detail     jsonb
);
CREATE INDEX IF NOT EXISTS audit_log_action_at ON audit_log (action, at DESC);
-- sessions: one row per signed-in device; revoking a row logs that device out at once (SECURITY.md R7).
CREATE TABLE IF NOT EXISTS sessions (
  id           text PRIMARY KEY,         -- random 32 hex, also inside the signed cookie
  username     text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz,
  ip           text,
  user_agent   text
);
CREATE INDEX IF NOT EXISTS sessions_open ON sessions (expires_at) WHERE revoked_at IS NULL;
-- rate_limits: one row per counted hit, shared by every app process (was in memory per container).
CREATE TABLE IF NOT EXISTS rate_limits (
  key text NOT NULL,
  at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rate_limits_key_at ON rate_limits (key, at);
-- security_events: what the edge and the host saw (CrowdSec alerts, file integrity, self-heal, disk/cert/backup),
-- written by deploy/vps/security-watch.sh; dedupe stops one alert being stored twice.
CREATE TABLE IF NOT EXISTS security_events (
  id        bigserial PRIMARY KEY,
  at        timestamptz NOT NULL DEFAULT now(),
  kind      text NOT NULL CHECK (kind IN ('crowdsec','integrity','heal','disk','cert','backup')),
  severity  text NOT NULL DEFAULT 'info' CHECK (severity IN ('info','warn','high')),
  scenario  text,
  ip        text,
  country   text,
  detail    jsonb,
  dedupe    text UNIQUE
);
CREATE INDEX IF NOT EXISTS security_events_kind_at ON security_events (kind, at DESC);
-- P5: characters, LoRA training, character UGC (port of ngoma's rights_gate). Re-runnable.
-- A character is a face the factory may train on or generate. consent: {"file_key": "characters/<id>/consent/<file>",
-- "rights": "owned"|"licensed", "by": "<who signed / who recorded it>", "at": "<timestamptz>"}.
-- Fictional characters need owned/licensed refs but no signed release; public figures are always refused.
CREATE TABLE IF NOT EXISTS characters (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand         text NOT NULL CHECK (brand ~ '^[a-z0-9][a-z0-9-]{0,31}$'),
  name          text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  trigger       text NOT NULL UNIQUE CHECK (trigger ~ '^[a-z][a-z0-9_]{2,23}$'),
  kind          text NOT NULL CHECK (kind IN ('real','fictional')),
  public_figure boolean NOT NULL DEFAULT false,
  consent       jsonb NOT NULL DEFAULT '{}',
  status        text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ready','training','trained','failed','archived')),
  voice_id      text,                       -- Fish voice for this character's UGC
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS characters_brand ON characters (brand, status, created_at DESC);

CREATE TABLE IF NOT EXISTS character_assets (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id  uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  kind          text NOT NULL DEFAULT 'ref' CHECK (kind IN ('ref','consent')),
  r2_key        text NOT NULL UNIQUE,
  caption       text,                       -- training caption (starts with the trigger word)
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (r2_key LIKE 'characters/' || character_id::text || '/' || CASE kind WHEN 'ref' THEN 'refs/' ELSE 'consent/' END || '%'
         AND r2_key !~ '(^|/)\.\.(/|$)')
);
CREATE INDEX IF NOT EXISTS character_assets_char ON character_assets (character_id, kind);

CREATE TABLE IF NOT EXISTS loras (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id  uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  base          text NOT NULL DEFAULT 'klein-9b' CHECK (base IN ('klein-9b','krea-2')),
  rank          int  NOT NULL DEFAULT 16 CHECK (rank IN (4,8,16,32,64,128)),
  steps         int  NOT NULL DEFAULT 3000 CHECK (steps BETWEEN 100 AND 20000),
  r2_key        text,                       -- models/loras/<id>.safetensors
  sha256        text,
  quote_usd     numeric NOT NULL,           -- shown to and approved by a person before the pod starts
  cost_usd      numeric,
  samples       jsonb NOT NULL DEFAULT '[]',
  status        text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','training','done','failed','cancelled')),
  approved_by   text NOT NULL,
  approved_at   timestamptz NOT NULL DEFAULT now(),
  error         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (r2_key IS NULL OR r2_key = 'models/loras/' || id::text || '.safetensors')
);
CREATE INDEX IF NOT EXISTS loras_char ON loras (character_id, status, created_at DESC);

-- The gate. True when this face may be trained on or used: owned/licensed, never a public figure, and either
-- fictional or a real person with a signed release (file + who + when).
CREATE OR REPLACE FUNCTION consent_ok(kind text, public_figure boolean, consent jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(consent->>'rights', '') IN ('owned','licensed')
     AND NOT coalesce(public_figure, true)
     AND (kind = 'fictional'
          OR (kind = 'real' AND coalesce(consent->>'file_key', '') <> '' AND coalesce(consent->>'by', '') <> ''
              AND coalesce(consent->>'at', '') <> ''))
$$;

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_kind_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_kind_check
  CHECK (kind IN ('transcribe','plan','render','qa','refix','publish','tts','lora_train','ugc_gen'));

-- Every lora_train / ugc_gen job passes the gate in the database, whoever wrote it (app, orchestrator, a person in psql).
--   lora_train: payload {lora_id}; the lora row's character must pass consent_ok and the lora must be approved.
--   ugc_gen:    payload {mode: 'character', character_id} -> that character must pass consent_ok;
--               payload {mode: 'one_image', subject: {kind, public_figure, consent}} -> the subject must pass it.
CREATE OR REPLACE FUNCTION jobs_consent_gate() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c characters; s jsonb; l loras;
BEGIN
  IF NEW.kind = 'lora_train' THEN
    SELECT * INTO l FROM loras WHERE id = (NEW.payload->>'lora_id')::uuid;
    IF l.id IS NULL THEN RAISE EXCEPTION 'consent gate: lora_train needs payload.lora_id of an existing lora'; END IF;
    IF coalesce(l.approved_by, '') = '' OR l.quote_usd IS NULL THEN
      RAISE EXCEPTION 'consent gate: training spends GPU money and needs an approved quote';
    END IF;
    SELECT * INTO c FROM characters WHERE id = l.character_id;
  ELSIF NEW.kind = 'ugc_gen' THEN
    IF NEW.payload->>'mode' = 'character' THEN
      SELECT * INTO c FROM characters WHERE id = (NEW.payload->>'character_id')::uuid;
      IF c.id IS NULL THEN RAISE EXCEPTION 'consent gate: ugc_gen character not found'; END IF;
    ELSIF NEW.payload->>'mode' = 'one_image' THEN
      s := NEW.payload->'subject';
      IF s IS NULL OR NOT consent_ok(s->>'kind', (s->>'public_figure')::boolean, coalesce(s->'consent', '{}')) THEN
        RAISE EXCEPTION 'consent gate: the person in this image has no consent record (or is a public figure)';
      END IF;
      RETURN NEW;
    ELSE
      RAISE EXCEPTION 'consent gate: ugc_gen mode must be character or one_image';
    END IF;
  ELSE
    RETURN NEW;
  END IF;
  IF NOT consent_ok(c.kind, c.public_figure, c.consent) THEN
    RAISE EXCEPTION 'consent gate: character % has no consent record (or is a public figure)', c.name;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS jobs_consent_gate ON jobs;
CREATE TRIGGER jobs_consent_gate BEFORE INSERT OR UPDATE OF kind, payload ON jobs
  FOR EACH ROW EXECUTE FUNCTION jobs_consent_gate();
-- Command Center (P1) + usage meter (P2). Re-runnable.
-- usage_events: one row per paid call (Claude, OpenRouter, Hermes, Fish/ElevenLabs, RunPod). est = a price estimate
-- (RunPod billed seconds x GPU_PRICE_PER_S, TTS chars x list price), not a bill.
CREATE TABLE IF NOT EXISTS usage_events (
  id            bigserial PRIMARY KEY,
  ts            timestamptz NOT NULL DEFAULT now(),
  brand         text CHECK (brand IS NULL OR brand ~ '^[a-z0-9][a-z0-9-]{0,31}$'),
  piece_id      uuid REFERENCES pieces(id) ON DELETE SET NULL,
  job_id        uuid REFERENCES jobs(id) ON DELETE SET NULL,
  provider      text NOT NULL CHECK (provider IN ('claude','anthropic','openrouter','hermes','fish','elevenlabs','runpod')),
  model         text,
  kind          text NOT NULL,             -- plan | refix | lesson | copy | draft | regen | tts | transcribe | render | qa
  tokens_in     int NOT NULL DEFAULT 0,
  tokens_out    int NOT NULL DEFAULT 0,
  cached_tokens int NOT NULL DEFAULT 0,
  gpu_s         numeric NOT NULL DEFAULT 0,
  chars         int NOT NULL DEFAULT 0,
  usd           numeric NOT NULL DEFAULT 0,
  est           boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS usage_events_ts ON usage_events (ts DESC);
CREATE INDEX IF NOT EXISTS usage_events_provider ON usage_events (provider, ts DESC);

-- Daily budgets per provider (USD); the meter colours at 80 % and 100 %.
CREATE TABLE IF NOT EXISTS usage_budgets (
  provider   text PRIMARY KEY,
  daily_usd  numeric NOT NULL CHECK (daily_usd >= 0)
);
INSERT INTO usage_budgets (provider, daily_usd) VALUES
  ('claude', 20), ('runpod', 10), ('openrouter', 2), ('hermes', 2), ('fish', 3), ('elevenlabs', 3), ('anthropic', 5)
ON CONFLICT DO NOTHING;

-- Live events: every status change on sources / pieces / jobs and every usage row is a NOTIFY on channel
-- creator_events, so the orchestrator, the app and any hand-run SQL all feed /api/events without code at each
-- UPDATE. Payload is small JSON (the 8 kB NOTIFY limit is never near).
CREATE OR REPLACE FUNCTION creator_notify() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  payload jsonb;
BEGIN
  IF TG_TABLE_NAME = 'usage_events' THEN
    payload := jsonb_build_object('t', 'usage', 'provider', NEW.provider, 'kind', NEW.kind, 'brand', NEW.brand,
      'model', NEW.model, 'tokens', NEW.tokens_in + NEW.tokens_out, 'gpu_s', NEW.gpu_s, 'usd', NEW.usd);
  ELSIF TG_OP = 'UPDATE' AND NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  ELSIF TG_TABLE_NAME = 'jobs' THEN
    payload := jsonb_build_object('t', 'job', 'id', NEW.id, 'kind', NEW.kind, 'status', NEW.status,
      'piece_id', NEW.piece_id, 'source_id', NEW.source_id);
  ELSE
    payload := jsonb_build_object('t', left(TG_TABLE_NAME, -1), 'id', NEW.id, 'status', NEW.status, 'brand', NEW.brand);
  END IF;
  PERFORM pg_notify('creator_events', payload::text);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS creator_notify ON sources;
CREATE TRIGGER creator_notify AFTER INSERT OR UPDATE OF status ON sources FOR EACH ROW EXECUTE FUNCTION creator_notify();
DROP TRIGGER IF EXISTS creator_notify ON pieces;
CREATE TRIGGER creator_notify AFTER INSERT OR UPDATE OF status ON pieces FOR EACH ROW EXECUTE FUNCTION creator_notify();
DROP TRIGGER IF EXISTS creator_notify ON jobs;
CREATE TRIGGER creator_notify AFTER INSERT OR UPDATE OF status ON jobs FOR EACH ROW EXECUTE FUNCTION creator_notify();
DROP TRIGGER IF EXISTS creator_notify ON usage_events;
CREATE TRIGGER creator_notify AFTER INSERT ON usage_events FOR EACH ROW EXECUTE FUNCTION creator_notify();

-- Per-user sessions (app/lib/scope.ts): which signed-in user a push subscription belongs to, so a brand's
-- notifications only reach people who own that brand (brands.json owners / APP_ADMINS). Re-runnable.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint text PRIMARY KEY, keys jsonb NOT NULL,
  brand text DEFAULT 'all' CHECK (brand ~ '^[a-z0-9][a-z0-9-]{0,31}$'), user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(), last_ok_at timestamptz, failures int NOT NULL DEFAULT 0
);
ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS app_user text;

-- Team members and roles per brand (app/lib/team.ts). A login is an app_users row (bcrypt hash, picture) or an
-- APP_USERS entry; team_members says which brands it sees and as what: owner (approves / rejects, manages the
-- team) and/or editor (gets rejected pieces, writes the fix notes, sends them to Claude).
CREATE TABLE IF NOT EXISTS app_users (
  username      text PRIMARY KEY,
  display_name  text,
  avatar        text,                 -- small data: URL (the app resizes to 160 px before upload)
  password_hash text,                 -- bcrypt; NULL = only APP_USERS can sign this name in
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS team_members (
  brand      text NOT NULL,
  username   text NOT NULL,
  roles      text[] NOT NULL DEFAULT '{editor}',
  added_by   text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (brand, username)
);
-- human in the loop: an owner's reject parks the piece for the editor (editor_state 'pending'); the editor
-- drops it ('dropped') or sends notes to Claude ('sent', status -> fix_requested -> refix -> ready again).
ALTER TABLE pieces ADD COLUMN IF NOT EXISTS editor_state text;
ALTER TABLE pieces ADD COLUMN IF NOT EXISTS reviewed_by text;
ALTER TABLE pieces ADD COLUMN IF NOT EXISTS edited_by text;
CREATE INDEX IF NOT EXISTS pieces_editor ON pieces (brand, editor_state) WHERE editor_state IS NOT NULL;
INSERT INTO team_members (brand, username, roles) VALUES
  ('dan','danmejia','{owner}'), ('depthme','danmejia','{owner}'), ('dan','aktorking','{editor}'),
  ('james','jamesepale','{owner,editor}')
ON CONFLICT DO NOTHING;
