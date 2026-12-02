import { brandName, DEFAULT_BRAND } from './brands';
import { q } from './db';
import { isSlideKey } from './security';
import { fetchToFile, mediaUrl, storageMode } from './storage';
import {
  cachedIntegrations, channelsByBrand, parseChannelKey, postiz, postizConfigured, PostizError, type CreatePostRequest, type Media, type Platform, type PostItem, type TikTokPrivacy, postizFor, sameWorkspace, workspaceApis, type PostizApi,
} from './postiz';
import type { PostRef, Slides } from './types';
import type { Brand } from './brands';
import { renderCarousel, renderPlannedCarousels, tiktokSlides } from './carousel';
import { maybeCollect } from './analytics';
import { notify } from './notify';
import { planDate } from './slots';
import { checkReady, dailySummary } from './ready-notify';

// Publisher: approved pieces -> Postiz. Runs inside the app container (instrumentation.ts starts it).
//
// Queue = rows in `jobs` with kind='publish' (one per approval). A tick:
//   1. claims the oldest due job atomically (UPDATE ... RETURNING), so two app replicas never double-post;
//   2. uploads video (+ YouTube thumbnail for 16:9) with POST /upload, cached in jobs.result.media;
//   3. picks the date: "now", or the latest of Postiz's next free slot for each chosen channel;
//   4. makes ONE POST /posts with every chosen channel (one rate-limited request per piece);
//   5. sets pieces.status='scheduled', postiz_post_ids, scheduled_at.
// Create-post calls are capped at POSTIZ_RATE_LIMIT per rolling hour (default 30) and spaced at least
// 3600/limit seconds apart, so a burst of 30 approvals is spread over the hour, never sent at once.
// Status sync: GET /posts for scheduled pieces; all channels PUBLISHED -> 'posted'; ERROR -> shown on the card.

const MAX_ATTEMPTS = Number(process.env.PUBLISH_MAX_ATTEMPTS || 6);
const rateLimit = () => Math.max(1, Number(process.env.POSTIZ_RATE_LIMIT || 30));

type JobRow = {
  id: string;
  piece_id: string;
  attempts: number;
  payload: {
    channels?: string[];
    when: 'now' | 'slot';
    youtube?: { type: 'public' | 'unlisted' | 'private' };
    tiktok?: { privacy_level: TikTokPrivacy };
    instagram?: { post_type?: 'post' | 'story'; story?: boolean };
    draft?: 'publish' | 'postiz' | 'platform';
    next_try_at?: string;
    not_before?: string;
  };
  result: { media?: { video?: Media; thumb?: Media; slides?: Media[] }; create_calls?: string[]; error?: string } | null;
};
type PieceRow = {
  id: string; brand: Brand; slot: number | null; meta: { description?: string; tags?: string } | null; format: '9x16' | '16x9' | '4x5'; slides: Slides | null; title: string | null; hook: string | null; caption: string | null;
  hashtags: string[] | null; platforms: string[]; video_key: string | null; thumb_key: string | null; status: string;
};

const log = (...a: unknown[]) => console.log('[publisher]', ...a);

/** Seconds until the next create-post call is allowed (0 = now). */
export async function rateGate(): Promise<{ wait_s: number; used: number; limit: number }> {
  const limit = rateLimit();
  const [r] = await q<{ used: number; last: string | null; oldest: string | null }>(
    `SELECT count(*)::int AS used, max(t::timestamptz) AS last, min(t::timestamptz) AS oldest
     FROM jobs j, jsonb_array_elements_text(coalesce(j.result->'create_calls','[]'::jsonb)) t
     WHERE j.kind='publish' AND t::timestamptz > now() - interval '1 hour'`,
  );
  const now = Date.now();
  let wait = 0;
  if (r.last) wait = Math.max(wait, new Date(r.last).getTime() + (3600 / limit) * 1000 - now);
  if (r.used >= limit && r.oldest) wait = Math.max(wait, new Date(r.oldest).getTime() + 3600_000 - now);
  return { wait_s: Math.ceil(Math.max(0, wait) / 1000), used: r.used, limit };
}

async function claimJob(): Promise<JobRow | null> {
  const [job] = await q<JobRow>(
    `UPDATE jobs SET status='running', attempts=attempts+1, updated_at=now()
     WHERE id = (
       SELECT j.id FROM jobs j JOIN pieces p ON p.id = j.piece_id
       WHERE j.kind='publish' AND j.status='queued' AND p.status='approved'
         AND coalesce((j.payload->>'not_before')::timestamptz, j.created_at) <= now()
         AND coalesce((j.payload->>'next_try_at')::timestamptz, '-infinity'::timestamptz) <= now()
       ORDER BY CASE j.payload->>'when' WHEN 'now' THEN 0 ELSE 1 END, j.created_at
       LIMIT 1 FOR UPDATE SKIP LOCKED)
     RETURNING id, piece_id, attempts, payload, result`,
  );
  return job || null;
}

async function saveResult(jobId: string, patch: Record<string, unknown>) {
  await q(`UPDATE jobs SET result = coalesce(result,'{}'::jsonb) || $2::jsonb, updated_at=now() WHERE id=$1`, [jobId, JSON.stringify(patch)]);
}

/** Per-piece tracked link (APP_PUBLIC_URL/go/<piece>?p=<platform>) for descriptions that allow links. */
export function trackedLink(pieceId: string, platform: string): string | null {
  const base = process.env.APP_PUBLIC_URL || (process.env.DOMAIN ? `https://app.${process.env.DOMAIN}` : '');
  if (!base || !process.env.CONVERSION_TARGET_URL || process.env.TRACKED_LINKS === 'false') return null;
  return `${base.replace(/\/+$/, '')}/go/${pieceId.slice(0, 8)}?p=${platform}`;
}

const hashLine = (tags: string[]) => tags.map((t) => '#' + t.replace(/^#+/, '')).join(' ');
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

export interface Target { key: string; brand: Brand; platform: Platform; integ: { id: string; identifier: string } }

export function buildPosts(
  piece: PieceRow,
  job: JobRow,
  targets: Target[],
  media: { video?: Media; thumb?: Media; slides?: Media[] },
): PostItem[] {
  const tags = (piece.hashtags || []).map((t) => t.replace(/^#+/, '')).filter(Boolean);
  const caption = (piece.caption || '').trim();
  const social = [caption, hashLine(tags)].filter(Boolean).join('\n\n');
  const link = trackedLink(piece.id, 'youtube');
  const ytText = (piece.meta?.description || '').trim() || caption; // YouTube description (regenerated in the app) or the caption
  const posts: PostItem[] = [];
  const isCarousel = piece.format === '4x5';
  const imgs = isCarousel ? (media.slides || []).slice(0, 10) : [media.video!];
  for (const tg of targets) {
    const p = tg.platform;
    if (isCarousel && p === 'youtube') continue; // YouTube has no carousel posts
    const i = tg.integ;
    if (p === 'youtube') {
      posts.push({
        integration: { id: i.id },
        value: [{ content: clip(link ? `${ytText}\n\n${link}\n\n${hashLine(tags)}`.trim() : [ytText, hashLine(tags)].filter(Boolean).join('\n\n'), 4900), image: [media.video!] }],
        settings: {
          __type: 'youtube',
          title: clip((piece.title || piece.hook || 'Untitled').trim(), 100),
          type: job.payload.draft === 'platform' ? 'private' : (job.payload.youtube?.type || 'public'), // platform draft = private upload
          selfDeclaredMadeForKids: 'no',
          tags: (piece.meta?.tags ? piece.meta.tags.split(/\s*,\s*/).filter(Boolean) : tags).slice(0, 30).map((t) => ({ value: t, label: t })),
          ...(media.thumb ? { thumbnail: media.thumb } : {}),
        },
      });
    } else if (p === 'instagram') {
      // 'post' = a Reel (single video) or a carousel (2-10 images); 'story' = a Story. Approve sheet: Reel / Story / Both.
      // Stories take one video, so a carousel always goes as a post.
      const ig = job.payload.instagram || {};
      const types: ('post' | 'story')[] = piece.format === '4x5' ? ['post'] : ig.story ? ['post', 'story'] : [ig.post_type === 'story' ? 'story' : 'post'];
      for (const post_type of types) {
        posts.push({
          integration: { id: i.id },
          value: [{ content: clip([caption, hashLine(tags.slice(0, 5))].filter(Boolean).join('\n\n'), 2200), image: imgs }], // Instagram caps hashtags at 5; 2-10 images = carousel post
          settings: {
            __type: i.identifier === 'instagram-standalone' ? 'instagram-standalone' : 'instagram',
            post_type,
            is_trial_reel: false,
            collaborators: [],
          },
        });
      }
    } else if (p === 'tiktok') {
      posts.push({
        integration: { id: i.id },
        value: [{ content: clip(social, 2000), image: isCarousel ? ((media as { tt_slides?: Media[] }).tt_slides || imgs) : imgs }], // TikTok caption limit 2,000; images = photo mode
        settings: {
          __type: 'tiktok',
          title: clip((piece.hook || piece.title || '').trim(), 90),
          // Before TikTok's Direct Post audit passes, TikTok only accepts SELF_ONLY: set POSTIZ_TIKTOK_PRIVACY=SELF_ONLY to force it.
          privacy_level: (process.env.POSTIZ_TIKTOK_PRIVACY as TikTokPrivacy) || job.payload.tiktok?.privacy_level || 'PUBLIC_TO_EVERYONE',
          duet: true,
          stitch: true,
          comment: true,
          autoAddMusic: isCarousel ? 'yes' : 'no', // photo posts only: TikTok adds a trending sound
          brand_content_toggle: false,
          brand_organic_toggle: false,
          video_made_with_ai: false,
          // UPLOAD = TikTok inbox draft Dan finishes in the app (Postiz then reports it PUBLISHED).
          content_posting_method: job.payload.draft === 'platform' || process.env.POSTIZ_TIKTOK_METHOD === 'UPLOAD' ? 'UPLOAD' : 'DIRECT_POST', // UPLOAD = TikTok inbox draft
        },
      });
    }
  }
  return posts;
}

// POSTIZ_UPLOAD_MODE: multipart (default) streams the file to POST /upload; url hands Postiz a 1 h presigned
// R2 URL via POST /upload-from-url. With multipart, a 413 (body too large) falls back to url automatically.
async function uploadKey(key: string, type: string, pz: PostizApi = postiz): Promise<Media> {
  const viaUrl = async () => {
    const u = await mediaUrl(key);
    if (!u || !/^https:/.test(u)) throw new PostizError('upload-from-url needs R2 storage (public HTTPS URL)', 0);
    const m = await pz.uploadFromUrl(u);
    return { id: m.id, path: m.path };
  };
  if (process.env.POSTIZ_UPLOAD_MODE === 'url') return viaUrl();
  try {
    return await uploadMultipart(key, type, pz);
  } catch (e) {
    if ((e as PostizError).status === 413 && storageMode() === 'r2') {
      log(`multipart upload too large for Postiz, retrying ${key} via upload-from-url`);
      return viaUrl();
    }
    throw e;
  }
}

async function uploadMultipart(key: string, type: string, pz: PostizApi = postiz): Promise<Media> {
  const f = await fetchToFile(key);
  try {
    const m = await pz.upload(f.file, type);
    return { id: m.id, path: m.path };
  } finally {
    await f.cleanup();
  }
}

async function fail(job: JobRow, err: unknown) {
  const e = err as PostizError;
  const msg = (e && e.message) || String(err);
  const createdMaybe = (e as { createdMaybe?: boolean }).createdMaybe;
  // Unknown outcome of a create call (timeout / network after sending): never auto-retry, it could double-post.
  const permanent = createdMaybe || job.attempts >= MAX_ATTEMPTS || e?.status === 400 || e?.status === 401 || e?.status === 403; // a rejected body will not fix itself
  let delayS = Math.min(3600, 60 * 2 ** (job.attempts - 1)); // 1, 2, 4, 8, 16, 32 min
  if (e?.status === 429) delayS = Math.max(e.retryAfterS || 0, 15 * 60);
  const note = createdMaybe ? ' (outcome unknown: check the Postiz calendar before retrying)' : '';
  log(`job ${job.id} attempt ${job.attempts} failed: ${msg}${permanent ? ' -> failed' : ` -> retry in ${delayS}s`}`);
  if (permanent) {
    const [p] = await q<{ title: string | null; hook: string | null; brand: string }>(`SELECT title, hook, brand FROM pieces WHERE id=$1`, [job.piece_id]).catch(() => []);
    void notify(`Publishing failed: "${p?.title || p?.hook || job.piece_id}"\n${msg}${note}\nRetry it in the app: Profile → Queue.`, { dedupeKey: `pubfail:${job.id}`, brand: p?.brand });
  }
  await q(
    `UPDATE jobs SET status=$2, payload = payload || $3::jsonb, result = coalesce(result,'{}'::jsonb) || $4::jsonb, updated_at=now() WHERE id=$1`,
    [
      job.id,
      permanent ? 'failed' : 'queued',
      JSON.stringify(permanent ? {} : { next_try_at: new Date(Date.now() + delayS * 1000).toISOString() }),
      JSON.stringify({ error: msg + note, failed_at: new Date().toISOString() }),
    ],
  );
}

async function publishOne(): Promise<boolean> {
  const gate = await rateGate();
  if (gate.wait_s > 0) return false;
  const job = await claimJob();
  if (!job) return false;
  try {
    const [piece] = await q<PieceRow>(
      `SELECT id, brand, slot, meta, format, title, hook, caption, hashtags, platforms, video_key, thumb_key, status, slides FROM pieces WHERE id=$1`,
      [job.piece_id],
    );
    if (!piece || piece.status !== 'approved') {
      await q(`UPDATE jobs SET status='failed', result = coalesce(result,'{}'::jsonb) || '{"error":"piece no longer approved"}'::jsonb WHERE id=$1`, [job.id]);
      return true;
    }
    if (piece.format === '4x5') piece.platforms = piece.platforms.filter((p) => p !== 'youtube');
    if (piece.format !== '4x5' && !piece.video_key) throw new PostizError('piece has no video_key', 0);
    // a piece may only publish its own files: video_key/thumb_key are written from job outputs (deploy/SECURITY.md F4)
    for (const k of [piece.video_key, piece.thumb_key]) {
      if (k && !k.startsWith(`pieces/${piece.id}/`)) throw new PostizError(`refusing to publish ${k}: not under pieces/${piece.id}/`, 0);
    }
    // channels chosen in the approve sheet ("<brand>:<platform>"); older jobs: the piece's brand x platforms
    const keys = (job.payload.channels?.length ? job.payload.channels : piece.platforms.map((p) => `${piece.brand || DEFAULT_BRAND}:${p}`))
      .filter((k) => !(piece.format === '4x5' && k.endsWith(':youtube')));
    const resolve = (map: ReturnType<typeof channelsByBrand>) =>
      keys.map((k) => { const c = parseChannelKey(k); return c ? { key: k, ...c, integ: map[c.brand][c.platform] } : null; }).filter(Boolean) as (Omit<Target, 'integ'> & { integ?: Target['integ'] })[];
    let found = resolve(channelsByBrand(await cachedIntegrations()));
    if (found.some((x) => !x.integ)) found = resolve(channelsByBrand(await cachedIntegrations(0))); // just connected?
    const missing = found.filter((x) => !x.integ).map((x) => `${brandName(x.brand)} ${x.platform}`);
    if (missing.length && missing.length === found.length) throw new PostizError(`No ${missing.join(', ')} channel connected in Postiz`, 0);
    if (missing.length) {
      log(`job ${job.id}: skipping ${missing.join(', ')} (not connected in Postiz)`);
      await saveResult(job.id, { skipped: missing });
    }
    // one Postiz workspace per post: the piece brand's own (POSTIZ_API_KEY_<BRAND>) or the shared one
    const pz = postizFor(piece.brand);
    const all = found.filter((x) => x.integ) as Target[];
    const targets = all.filter((t) => sameWorkspace(piece.brand, t.brand));
    if (targets.length < all.length) log(`piece ${piece.id}: skipped ${all.length - targets.length} channel(s) in another Postiz workspace`);
    if (!targets.length) throw new Error("no selected channel is in this brand's Postiz workspace");

    // 1. Upload (once; reused on retries).
    const media = { ...(job.result?.media || {}) };
    if (piece.format === '4x5') {
      if (!media.slides?.length) {
        let slides = piece.slides;
        if (!slides?.rendered_at || slides.slides.some((x) => !isSlideKey(x.png_key, piece.id))) slides = (await renderCarousel(piece.id)).slides;
        const up: Media[] = [];
        for (const sl of slides!.slides.slice(0, 10)) {
          // only this piece's own rendered slides can go public (png_key comes from slide JSON)
          if (!isSlideKey(sl.png_key, piece.id)) throw new Error(`slide ${sl.n}: unexpected png_key`);
          up.push(await uploadKey(sl.png_key, 'image/png', pz));
        }
        media.slides = up;
        // TikTok gets the 9:16 safe-zone versions (photo mode covers the bottom of a 4:5 slide)
        if (targets.some((t) => t.platform === 'tiktok')) {
          const tt: Media[] = [];
          for (const k of await tiktokSlides(piece.id, slides!)) tt.push(await uploadKey(k, 'image/png', pz));
          (media as { tt_slides?: Media[] }).tt_slides = tt;
        }
        await saveResult(job.id, { media });
      }
    } else if (!media.video) {
      media.video = await uploadKey(piece.video_key!, 'video/mp4', pz);
      await saveResult(job.id, { media });
    }
    const wantThumb = piece.platforms.includes('youtube') && piece.format === '16x9' && piece.thumb_key && process.env.POSTIZ_YOUTUBE_THUMBNAIL !== 'false';
    if (wantThumb && !media.thumb) {
      media.thumb = await uploadKey(piece.thumb_key!, 'image/jpeg', pz);
      await saveResult(job.id, { media });
    }

    // 2. Date: "now", the piece's DepthMe slot, or the latest of Postiz's next free slots; then platform_caps
    //    (a channel at its per_day cap moves the post to the next day, recorded in jobs.result.rolled).
    let type: 'now' | 'schedule' = 'schedule';
    let date = new Date(Date.now() + 60_000);
    if (job.payload.when === 'now') {
      type = 'now';
      date = new Date();
    } else if (piece.slot == null) {
      for (const tg of targets) {
        const p = tg.platform;
        try {
          const s = await pz.findSlot(tg.integ.id);
          const d = new Date(s.date);
          if (!Number.isNaN(d.getTime()) && d > date) date = d;
        } catch (e) {
          log(`find-slot ${p} failed, using now+1min: ${(e as Error).message}`);
        }
      }
    }
    const plan = await planDate({ pieceId: piece.id, brand: piece.brand, slot: piece.slot, keys: targets.map((t) => t.key), when: job.payload.when === 'now' ? 'now' : 'slot', base: date });
    date = plan.date;
    if (plan.date.getTime() > Date.now() + 120_000) type = 'schedule';
    await saveResult(job.id, { rolled: plan.rolled });
    if (plan.rolled) log(`job ${job.id}: ${plan.rolled.reason} -> ${plan.rolled.to}`);

    // 3. Create (rate-limited). Record the call before sending so a crash still counts it.
    //    Drafts: 'postiz' = the whole post is a Postiz draft (nothing reaches a platform); 'platform' = TikTok inbox
    //    draft + YouTube private now, and Instagram (no drafts API) as a separate Postiz draft.
    const draft = job.payload.draft || 'publish';
    const igDraft = draft === 'platform' ? targets.filter((t) => t.platform === 'instagram') : [];
    const live = draft === 'platform' ? targets.filter((t) => t.platform !== 'instagram') : targets;
    if (draft !== 'publish') date = new Date();
    const body: CreatePostRequest = { type: draft === 'postiz' ? 'draft' : draft === 'platform' ? 'now' : type, date: date.toISOString(), shortLink: false, tags: [],
                                      posts: buildPosts(piece, job, live, media) };
    const gate2 = await rateGate();
    if (gate2.wait_s > 0) {
      await q(`UPDATE jobs SET status='queued', attempts=attempts-1, updated_at=now() WHERE id=$1`, [job.id]);
      return false;
    }
    await q(
      `UPDATE jobs SET result = jsonb_set(coalesce(result,'{}'::jsonb), '{create_calls}', coalesce(result->'create_calls','[]'::jsonb) || to_jsonb(now()::text)) WHERE id=$1`,
      [job.id],
    );
    let created: Awaited<ReturnType<PostizApi['createPost']>> = [];
    try {
      if (body.posts.length) created = await pz.createPost(body);
      if (igDraft.length) created = [...created, ...(await pz.createPost({ ...body, type: 'draft', posts: buildPosts(piece, job, igDraft, media) }))];
    } catch (e) {
      const pe = e as PostizError & { createdMaybe?: boolean };
      if (pe.status === 0) pe.createdMaybe = true; // network error or timeout after sending: outcome unknown
      throw pe;
    }
    const ids: Record<string, PostRef> = {};
    for (const tg of targets) {
      const hit = created.find((c) => c.integration === tg.integ.id);
      if (hit) ids[tg.key] = { postId: hit.postId, integration: hit.integration, platform: tg.platform, brand: tg.brand, publishDate: body.date,
                               state: draft === 'postiz' || igDraft.includes(tg) ? 'DRAFT' : 'QUEUE' };
    }
    await q(
      `UPDATE pieces SET status='scheduled', postiz_post_ids=$2, scheduled_at=$3, updated_at=now() WHERE id=$1 AND status='approved'`,
      [piece.id, JSON.stringify(ids), body.date],
    );
    await q(
      `UPDATE jobs SET status='done', result = coalesce(result,'{}'::jsonb) - 'error' || $2::jsonb, updated_at=now() WHERE id=$1`,
      [job.id, JSON.stringify({ posts: created, date: body.date, type: body.type, draft })],
    );
    log(`piece ${piece.id} -> ${Object.keys(ids).join(', ')} at ${body.date} (${type})`);
    return true;
  } catch (e) {
    await fail(job, e);
    return true;
  }
}

/** Mirror Postiz post states back onto scheduled pieces. GET /posts is not rate-limited. */
export async function syncStatuses(): Promise<void> {
  const rows = await q<{ id: string; scheduled_at: string; postiz_post_ids: Record<string, PostRef>; brand: string; title: string | null }>(
    `SELECT id, scheduled_at, postiz_post_ids, brand, title FROM pieces WHERE status='scheduled' AND postiz_post_ids IS NOT NULL ORDER BY scheduled_at LIMIT 200`,
  );
  if (!rows.length) return;
  const times = rows.map((r) => new Date(r.scheduled_at || Date.now()).getTime());
  const start = new Date(Math.min(...times) - 2 * 86400_000).toISOString();
  const end = new Date(Math.max(...times) + 2 * 86400_000).toISOString();
  const posts = (await Promise.all(workspaceApis().map((w) => w.listPosts(start, end)))).flatMap((r) => r.posts);
  const byId = new Map(posts.map((p) => [p.id, p]));
  for (const r of rows) {
    const ids = { ...r.postiz_post_ids };
    let changed = false;
    for (const [plat, ref] of Object.entries(ids)) {
      const p = byId.get(ref.postId);
      if (!p) continue;
      const next: PostRef = { ...ref, state: p.state, releaseURL: p.releaseURL || ref.releaseURL, error: p.error ?? null, publishDate: p.publishDate || ref.publishDate };
      if (JSON.stringify(next) !== JSON.stringify(ref)) {
        ids[plat] = next;
        changed = true;
      }
    }
    const all = Object.values(ids);
    const posted = all.length > 0 && all.every((x) => x.state === 'PUBLISHED');
    for (const [plat, ref] of Object.entries(ids)) {
      if (ref.state === 'ERROR' && r.postiz_post_ids[plat]?.state !== 'ERROR') {
        void notify(`${plat} rejected a post: ${ref.error || 'no message from the platform'}\nCheck the Postiz calendar.`, { dedupeKey: `perr:${ref.postId}`, brand: r.brand });
      }
    }
    // the final links go to the brand's own group (NOTIFY_POSTED=false turns it off)
    if (posted && process.env.NOTIFY_POSTED !== 'false') {
      const links = all.map((x) => x.releaseURL).filter(Boolean).join('\n');
      void notify(`🚀 Live now: "${r.title || 'Untitled'}"\n${links}`, { dedupeKey: `posted:${r.id}`, brand: r.brand });
    }
    if (changed || posted) {
      await q(`UPDATE pieces SET postiz_post_ids=$2, status = CASE WHEN $3 THEN 'posted' ELSE status END, updated_at=now() WHERE id=$1`, [r.id, JSON.stringify(ids), posted]);
      if (posted) log(`piece ${r.id} posted`);
    }
  }
}

// ---- loop ----
const g = globalThis as unknown as { __danPub?: { timer?: NodeJS.Timeout; busy: boolean; lastSync: number; warned: boolean } };

export async function tick(): Promise<void> {
  const st = (g.__danPub ||= { busy: false, lastSync: 0, warned: false });
  if (st.busy) return;
  st.busy = true;
  try {
    if (!postizConfigured()) {
      if (!st.warned) log('POSTIZ_API_URL / POSTIZ_API_KEY not set: approvals wait in the queue');
      st.warned = true;
      await renderPlannedCarousels().catch((e) => log('carousel render', (e as Error).message));
      return;
    }
    await renderPlannedCarousels().catch((e) => log('carousel render', (e as Error).message));
    for (let i = 0; i < 5; i++) if (!(await publishOne())) break;
    await maybeCollect().catch((e) => log('analytics', (e as Error).message));
    if (Date.now() - st.lastSync > Number(process.env.POSTIZ_SYNC_S || 120) * 1000) {
      st.lastSync = Date.now();
      await syncStatuses();
    }
  } catch (e) {
    log('tick error', (e as Error).message);
  } finally {
    st.busy = false;
  }
}

export function startPublisher(): void {
  if (process.env.PUBLISHER_ENABLED === 'false') return log('disabled (PUBLISHER_ENABLED=false)');
  const st = (g.__danPub ||= { busy: false, lastSync: 0, warned: false });
  if (st.timer) return;
  const every = Math.max(5, Number(process.env.PUBLISHER_INTERVAL_S || 20)) * 1000;
  st.timer = setInterval(() => void tick(), every);
  // ready alerts on their own clock, so a slow upload or render never delays them
  let checking = false;
  setInterval(() => {
    if (checking) return;
    checking = true;
    checkReady().catch((e) => log('ready alerts', (e as Error).message))
      .then(() => dailySummary()).catch((e) => log('daily summary', (e as Error).message))
      .finally(() => { checking = false; });
  }, Number(process.env.NOTIFY_READY_CHECK_S || 15) * 1000);
  log(`started, every ${every / 1000}s, limit ${rateLimit()}/h`);
}
