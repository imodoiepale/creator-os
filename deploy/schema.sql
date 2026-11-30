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
