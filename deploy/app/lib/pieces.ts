import type { Scope } from './scope';
import { DEFAULT_BRAND } from '@/lib/brands';
import { q, tx } from './db';
import { mediaUrl } from './storage';
import { normTags, type ApproveBody, type Format, type Piece, type Stats, type UndoToken } from './types';
import type { Brand } from './brands';
import { parseChannelKey } from './postiz';
import { capUse, dailySlates, planDate } from './slots';

// All piece reads/writes the app does. The same SQL is documented in .claude/skills/content-db/SKILL.md.

export const UNDO_WINDOW_S = 5;
/** The publisher leaves a fresh approval alone this long, so Undo always wins. */
export const PUBLISH_GRACE_S = 10;

const PIECE_COLS = `p.id, p.brand, p.source_id, s.title AS source_title, p.format, p.recipe, p.title, p.hook, p.caption,
  coalesce(p.hashtags,'{}') AS hashtags, p.duration_s::float8 AS duration_s, p.status, coalesce(p.platforms,'{}') AS platforms,
  p.scheduled_at, p.postiz_post_ids, p.slides, p.slot, p.meta, p.created_at, p.updated_at, p.video_key, p.thumb_key,
  p.reject_reason, p.editor_state, p.reviewed_by, p.edited_by`;

type Row = Omit<Piece, 'video_url' | 'thumb_url'> & { video_key: string | null; thumb_key: string | null; pub?: Piece['publish'] };

async function withUrls(rows: Row[]): Promise<Piece[]> {
  return Promise.all(
    rows.map(async ({ video_key, thumb_key, pub, ...r }) => ({
      ...r,
      hashtags: normTags(r.hashtags || []),
      publish: pub ?? null,
      video_url: await mediaUrl(video_key),
      thumb_url: await mediaUrl(thumb_key),
    })),
  );
}

/** One story per creator (UGC: the Drive subfolder) or per source. SQL over pieces p JOIN sources s. */
export const STORY_KEY = `coalesce(p.meta->>'creator', CASE WHEN s.track = 'ugc' THEN split_part(s.title, ' / ', 1) END, s.id::text)`;

export async function readyFeed(format: Format | null, story: string | null, brand: Scope): Promise<Piece[]> {
  const rows = await q<Row>(
    `SELECT ${PIECE_COLS}, ${STORY_KEY} AS story FROM pieces p JOIN sources s ON s.id = p.source_id
     WHERE p.status = 'ready' AND ($1::text IS NULL OR p.format = $1) AND ($2::text IS NULL OR ${STORY_KEY} = $2)
       AND (p.brand = ANY($3::text[]))
     ORDER BY p.created_at DESC, p.id LIMIT 300`,
    [format, story, brand],
  );
  return withUrls(rows);
}

/** Approved / scheduled / posted (last 14 days) with the latest publish job, for the Queue tab. */
export async function queueFeed(brand: Scope): Promise<Piece[]> {
  const rows = await q<Row>(
    `SELECT ${PIECE_COLS},
       (SELECT json_build_object('job_id', j.id, 'status', j.status, 'attempts', j.attempts,
                 'error', j.result->>'error', 'next_try_at', j.payload->>'next_try_at', 'when', j.payload->>'when',
                 'rolled', coalesce(j.result->'rolled', j.payload->'rolled'))
          FROM jobs j WHERE j.piece_id = p.id AND j.kind = 'publish' ORDER BY j.created_at DESC LIMIT 1) AS pub
     FROM pieces p JOIN sources s ON s.id = p.source_id
     WHERE (p.status IN ('approved','scheduled')
        OR (p.status = 'posted' AND p.updated_at > now() - interval '14 days'))
       AND (p.brand = ANY($1::text[]))
     ORDER BY CASE p.status WHEN 'approved' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END,
              coalesce(p.scheduled_at, p.updated_at) ASC
     LIMIT 300`,
    [brand],
  );
  return withUrls(rows);
}

export async function stats(brand: Scope): Promise<Stats> {
  const [c] = await q<Record<string, number>>(
    `SELECT count(*) FILTER (WHERE status='ready')::int AS ready,
            count(*) FILTER (WHERE status='ready' AND format='9x16')::int AS ready_9x16,
            count(*) FILTER (WHERE status='ready' AND format='16x9')::int AS ready_16x9,
            count(*) FILTER (WHERE status='ready' AND format='4x5')::int AS ready_4x5,
            count(*) FILTER (WHERE status='approved')::int AS approved,
            count(*) FILTER (WHERE status='scheduled')::int AS scheduled,
            count(*) FILTER (WHERE status='posted')::int AS posted,
            count(*) FILTER (WHERE status='qa_failed')::int AS qa_failed
     FROM pieces WHERE (brand = ANY($1::text[]))`,
    [brand],
  );
  const [f] = await q<{ failed: number }>(
    `SELECT count(DISTINCT p.id)::int AS failed FROM pieces p
     JOIN LATERAL (SELECT status FROM jobs j WHERE j.piece_id = p.id AND j.kind='publish' ORDER BY created_at DESC LIMIT 1) j ON true
     WHERE p.status = 'approved' AND j.status = 'failed' AND (p.brand = ANY($1::text[]))`,
    [brand],
  );
  const sources = await q<{ id: string; title: string; ready: number }>(
    `SELECT ${STORY_KEY} AS id, min(CASE WHEN s.track = 'ugc' THEN split_part(s.title, ' / ', 1) ELSE s.title END) AS title,
            count(p.id)::int AS ready FROM sources s
     JOIN pieces p ON p.source_id = s.id AND p.status = 'ready' AND (p.brand = ANY($1::text[]))
     GROUP BY 1 ORDER BY max(p.created_at) DESC`,
    [brand],
  );
  const [daily, caps] = await Promise.all([dailySlates(brand), capUse(brand)]);
  return { ready: c.ready, ready_9x16: c.ready_9x16, ready_16x9: c.ready_16x9, ready_4x5: c.ready_4x5, approved: c.approved, scheduled: c.scheduled, posted: c.posted, failed: f.failed, qa_failed: c.qa_failed, sources, daily, caps };
}

export class ActionError extends Error {
  constructor(message: string, public status = 409) {
    super(message);
  }
}

type Snap = { id: string; source_id: string; status: string; title: string | null; caption: string | null; hashtags: string[] | null };

async function lockReady(query: <R extends object>(t: string, p?: unknown[]) => Promise<R[]>, id: string): Promise<Snap> {
  const [row] = await query<Snap>(`SELECT id, source_id, status, title, caption, hashtags FROM pieces WHERE id = $1 FOR UPDATE`, [id]);
  if (!row) throw new ActionError('piece not found', 404);
  if (row.status !== 'ready') throw new ActionError(`piece is ${row.status}, not ready`);
  return row;
}

const snapOf = (r: Snap): UndoToken['snapshot'] => ({ title: r.title, caption: r.caption, hashtags: r.hashtags || [] });

export async function approve(id: string, b: ApproveBody, by: string | null = null): Promise<UndoToken> {
  const [fmt] = await q<{ format: string; brand: Brand; slot: number | null }>(`SELECT format, brand, slot FROM pieces WHERE id=$1`, [id]);
  // channels "<brand>:<platform>"; older clients send only platforms (= the piece's own brand)
  const channels = [...new Set((b.channels?.length ? b.channels : (b.platforms || []).map((p) => `${fmt?.brand || DEFAULT_BRAND}:${p}`)))]
    .filter((k) => { const c = parseChannelKey(k); return !!c && !(fmt?.format === '4x5' && c.platform === 'youtube'); });
  const platforms = [...new Set(channels.map((k) => parseChannelKey(k)!.platform))];
  if (!platforms.length) throw new ActionError('pick at least one platform', 400);
  if (platforms.includes('youtube') && (b.title || '').trim().length < 2) throw new ActionError('YouTube needs a title (2-100 characters)', 400);
  const hashtags = normTags(b.hashtags || []);
  // Slot pieces get their slot time now (the card and the "x/10" strip show it); "now" approvals are checked
  // against the daily caps. Other "slot" approvals get Postiz's next free slot when the publisher sends them.
  const when = b.when === 'now' ? 'now' : 'slot';
  const plan = when === 'now' || fmt?.slot != null
    ? await planDate({ pieceId: id, brand: fmt?.brand || DEFAULT_BRAND, slot: fmt?.slot ?? null, keys: channels, when, base: new Date() })
    : null;
  return tx(async (query) => {
    const row = await lockReady(query, id);
    await query(
      `UPDATE pieces SET status='approved', platforms=$2, title=$3, caption=$4, hashtags=$5,
         scheduled_at = $6, reviewed_by = $7, updated_at=now() WHERE id=$1`,
      [id, platforms, (b.title || '').trim().slice(0, 100), b.caption ?? '', hashtags, plan ? plan.date.toISOString() : null, by],
    );
    const note = `channels=${channels.join(',')}; when=${b.when}${b.draft && b.draft !== 'publish' ? `; draft=${b.draft}` : ''}` +
      (row.title !== b.title || row.caption !== b.caption || (row.hashtags || []).join(' ') !== hashtags.join(' ') ? '; edited text' : '');
    const [fb] = await query<{ id: number }>(`INSERT INTO feedback (piece_id, kind, note) VALUES ($1,'approve',$2) RETURNING id`, [id, note]);
    const payload = {
      channels,
      when: b.when === 'now' ? 'now' : 'slot',
      youtube: { type: b.youtube_visibility || 'public' },
      tiktok: { privacy_level: b.tiktok_privacy || 'PUBLIC_TO_EVERYONE' },
      draft: b.draft === 'postiz' || b.draft === 'platform' ? b.draft : 'publish',
      instagram: b.instagram_as === 'story' ? { post_type: 'story' } : b.instagram_as === 'both' ? { post_type: 'post', story: true } : { post_type: 'post' },
      not_before: new Date(Date.now() + PUBLISH_GRACE_S * 1000).toISOString(),
      ...(plan?.rolled ? { rolled: plan.rolled } : {}),
    };
    const [job] = await query<{ id: string }>(
      `INSERT INTO jobs (kind, source_id, piece_id, payload) VALUES ('publish',$1,$2,$3) RETURNING id`,
      [row.source_id, id, JSON.stringify(payload)],
    );
    return { piece_id: id, feedback_id: Number(fb.id), job_id: job.id, snapshot: snapOf(row), scheduled_at: plan?.date.toISOString() ?? null, rolled: plan?.rolled ?? null };
  });
}

/** Owner's reject: the piece waits in the brand editor's inbox (editor_state 'pending'), see editorAct. */
export async function reject(id: string, reason: string, by: string | null = null): Promise<UndoToken> {
  const note = reason.trim().slice(0, 2000) || 'no reason given';
  return tx(async (query) => {
    const row = await lockReady(query, id);
    await query(`UPDATE pieces SET status='rejected', reject_reason=$2, editor_state='pending', reviewed_by=$3, updated_at=now() WHERE id=$1`, [id, note, by]);
    const [fb] = await query<{ id: number }>(`INSERT INTO feedback (piece_id, kind, note) VALUES ($1,'reject',$2) RETURNING id`, [id, note]);
    return { piece_id: id, feedback_id: Number(fb.id), job_id: null, snapshot: snapOf(row) };
  });
}

export async function requestFix(id: string, noteIn: string): Promise<UndoToken> {
  const note = noteIn.trim().slice(0, 4000);
  if (!note) throw new ActionError('write what to fix', 400);
  return tx(async (query) => {
    const row = await lockReady(query, id);
    await query(`UPDATE pieces SET status='fix_requested', fix_note=$2, updated_at=now() WHERE id=$1`, [id, note]);
    const [fb] = await query<{ id: number }>(`INSERT INTO feedback (piece_id, kind, note) VALUES ($1,'fix',$2) RETURNING id`, [id, note]);
    return { piece_id: id, feedback_id: Number(fb.id), job_id: null, snapshot: snapOf(row) };
  });
}

/** Puts a piece back to ready if the action is still fresh and nothing downstream picked it up. */
export async function undo(t: UndoToken): Promise<void> {
  await tx(async (query) => {
    const [row] = await query<{ status: string; fresh: boolean }>(
      `SELECT status, updated_at > now() - make_interval(secs => $2) AS fresh FROM pieces WHERE id=$1 FOR UPDATE`,
      [t.piece_id, UNDO_WINDOW_S + 10],
    );
    if (!row) throw new ActionError('piece not found', 404);
    if (!['approved', 'rejected', 'fix_requested'].includes(row.status) || !row.fresh) throw new ActionError('too late to undo');
    if (t.job_id) {
      const del = await query(`DELETE FROM jobs WHERE id=$1 AND kind='publish' AND status='queued' AND attempts=0 RETURNING id`, [t.job_id]);
      if (!del.length) throw new ActionError('already sent to Postiz');
    }
    await query(
      `UPDATE pieces SET status='ready', platforms='{}', scheduled_at=NULL, reject_reason=NULL, fix_note=NULL, editor_state=NULL,
         title=$2, caption=$3, hashtags=$4, updated_at=now() WHERE id=$1`,
      [t.piece_id, t.snapshot.title, t.snapshot.caption, t.snapshot.hashtags || []],
    );
    await query(`DELETE FROM feedback WHERE id=$1 AND piece_id=$2`, [t.feedback_id, t.piece_id]);
  });
}

/** Re-queue a failed publish job (button on the Queue card). */
export async function retryPublish(pieceId: string): Promise<void> {
  const rows = await q(
    `UPDATE jobs SET status='queued', attempts=0, payload = payload - 'next_try_at', result = coalesce(result,'{}'::jsonb) - 'error', updated_at=now()
     WHERE id = (SELECT id FROM jobs WHERE piece_id=$1 AND kind='publish' ORDER BY created_at DESC LIMIT 1)
       AND status='failed' AND EXISTS (SELECT 1 FROM pieces WHERE id=$1 AND status='approved')
     RETURNING id`,
    [pieceId],
  );
  if (!rows.length) throw new ActionError('nothing to retry');
}

/** Pieces that failed QA (any format) or whose carousel render errored: the "Needs attention" list. */
export async function attentionFeed(brand: Scope): Promise<(Piece & { qa_issues: string[]; attempts: number })[]> {
  const rows = await q<Row & { qa: Record<string, unknown> | null; attempts: number }>(
    `SELECT ${PIECE_COLS}, p.qa, p.attempts FROM pieces p JOIN sources s ON s.id = p.source_id
     WHERE (p.status = 'qa_failed' OR (p.status = 'planned' AND p.qa ? 'render_error'))
       AND (p.brand = ANY($1::text[]))
     ORDER BY p.updated_at DESC LIMIT 100`,
    [brand],
  );
  const pieces = await withUrls(rows.map(({ qa: _qa, attempts: _a, ...r }) => r));
  return pieces.map((p, i) => ({ ...p, qa_issues: qaIssues(rows[i].qa), attempts: rows[i].attempts }));
}

/** Human-readable issues from any QA json shape (app carousels: issues[]; GPU qa.json: reasons / checks / error). */
export function qaIssues(qa: Record<string, unknown> | null): string[] {
  if (!qa) return [];
  const out: string[] = [];
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  for (const i of arr(qa.issues)) if (typeof i === 'string') out.push(i);
  for (const i of arr(qa.reasons)) if (typeof i === 'string') out.push(i);
  for (const c of arr(qa.checks)) {
    const o = c as Record<string, unknown>;
    if (o && (o.ok === false || o.pass === false)) out.push(String(o.name || o.check || 'check') + (o.detail ? `: ${o.detail}` : ''));
  }
  if (typeof qa.render_error === 'string') out.push(`render error: ${qa.render_error}`);
  if (typeof qa.error === 'string') out.push(qa.error);
  return [...new Set(out)].slice(0, 12);
}

/** Editor's decision on a rejected piece: 'drop' it, or 'send' notes to Claude (status fix_requested -> the
 *  orchestrator's refix job -> ready again, back in the owner's review). */
export async function editorAct(id: string, action: 'drop' | 'send', noteIn: string, by: string | null): Promise<void> {
  const note = noteIn.trim().slice(0, 4000);
  if (action === 'send' && !note) throw new ActionError('write what Claude should change', 400);
  await tx(async (query) => {
    const [row] = await query<{ status: string; editor_state: string | null; reject_reason: string | null }>(
      `SELECT status, editor_state, reject_reason FROM pieces WHERE id=$1 FOR UPDATE`, [id]);
    if (!row) throw new ActionError('piece not found', 404);
    if (row.status !== 'rejected' || row.editor_state !== 'pending') throw new ActionError('this piece is no longer waiting for the editor');
    if (action === 'drop') {
      await query(`UPDATE pieces SET editor_state='dropped', edited_by=$2, updated_at=now() WHERE id=$1`, [id, by]);
      return;
    }
    const full = row.reject_reason ? `${note}

(Owner's reason: ${row.reject_reason})` : note;
    await query(`UPDATE pieces SET status='fix_requested', fix_note=$2, editor_state='sent', edited_by=$3, updated_at=now() WHERE id=$1`, [id, full, by]);
    await query(`INSERT INTO feedback (piece_id, kind, note) VALUES ($1,'fix',$2)`, [id, full]);
  });
}

/** The editor inbox: pieces an owner rejected that wait for a decision. */
export async function editorFeed(brand: Scope): Promise<Piece[]> {
  if (!brand.length) return [];
  return withUrls(await q<Row>(`SELECT ${PIECE_COLS} FROM pieces p JOIN sources s ON s.id = p.source_id
    WHERE p.status = 'rejected' AND p.editor_state = 'pending' AND p.brand = ANY($1::text[])
    ORDER BY p.updated_at DESC LIMIT 100`, [brand]));
}
