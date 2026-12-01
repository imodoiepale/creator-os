import { q } from './db';
import { BRANDS, DEFAULT_BRAND } from './brands';
import { hermesStream, type HermesMsg } from './hermes';
import { normTags } from './types';
import { ActionError } from './pieces';

// Regenerate one text field of a piece with Hermes, streamed to the phone. Nothing is saved by the stream:
// the app shows the new text next to the old one, and "Use it" saves it with saveText(), which keeps the
// previous versions in pieces.meta.text_versions (last 5 per field) so any of them can be restored.
//   title       : YouTube title (pieces.title, 2-100 chars)
//   description : YouTube description (pieces.meta.description; the publisher uses it for YouTube, caption elsewhere)
//   caption     : Instagram / TikTok caption (pieces.caption)
//   hashtags    : pieces.hashtags (3-5, no #)

export type Field = 'title' | 'description' | 'caption' | 'hashtags' | 'tags';
export const FIELDS: Field[] = ['title', 'description', 'caption', 'hashtags', 'tags'];
type Row = {
  id: string; brand: string; format: string; status: string; title: string | null; hook: string | null; caption: string | null;
  hashtags: string[] | null; meta: Record<string, unknown> | null; source_title: string; recipe: string; duration_s: number | null;
};

async function load(id: string): Promise<Row> {
  const [r] = await q<Row>(
    `SELECT p.id, p.brand, p.format, p.status, p.title, p.hook, p.caption, p.hashtags, p.meta, s.title AS source_title, p.recipe, p.duration_s::float8 AS duration_s
     FROM pieces p JOIN sources s ON s.id = p.source_id WHERE p.id = $1`,
    [id],
  );
  if (!r) throw new ActionError('piece not found', 404);
  return r;
}
export const current = (r: Pick<Row, 'title' | 'caption' | 'hashtags' | 'meta'>, f: Field): string =>
  f === 'title' ? r.title || '' : f === 'caption' ? r.caption || '' : f === 'hashtags' ? (r.hashtags || []).map((t) => '#' + t).join(' ')
    : f === 'tags' ? String((r.meta as { tags?: string } | null)?.tags || '')
    : String((r.meta as { description?: string } | null)?.description || '');

const RULES: Record<Field, string> = {
  title: 'A YouTube title, 40-70 characters (hard max 100). Front-load the curiosity or the payoff; include the main search word; no quotes, no hashtags, no ALL CAPS sentences (one CAPS word is fine). Output only the title.',
  description: 'A YouTube description: first line = the hook with the search keyword (it shows in search); then 2-4 short paragraphs that add to the video (what you will learn / why it matters); then one line inviting to subscribe; then 3 hashtags on the last line. No links, no timestamps unless given. Output only the description.',
  caption: 'An Instagram / TikTok caption: first line = the hook with a search keyword; then 2-5 short lines that add to the video; one clear ask (save, send, comment a word). Under 600 characters. No hashtags (they are separate). Output only the caption.',
  tags: 'YouTube SEO tags: comma-separated search phrases, under 500 characters in total. Output only the tags.',
  hashtags: 'Exactly 5 hashtags, most specific first, mixing one broad and four niche tags; lowercase, no spaces, each starting with #, on one line separated by spaces. Output only the hashtags.',
};

export async function regenPrompt(id: string, field: Field, hint: string): Promise<{ messages: HermesMsg[]; before: string }> {
  const r = await load(id);
  if (!FIELDS.includes(field)) throw new ActionError('unknown field', 400);
  if (['posted', 'scheduled'].includes(r.status)) throw new ActionError(`piece is ${r.status}: its text is already in Postiz`);
  if (r.format === '4x5' && (field === 'title' || field === 'description')) throw new ActionError('carousels have no YouTube title or description', 400);
  const kind = r.format === '9x16' ? `a ${Math.round(r.duration_s || 60)} s vertical Short / Reel / TikTok` : r.format === '16x9' ? `a ${Math.round((r.duration_s || 600) / 60)} min YouTube long-form video` : 'an Instagram / TikTok carousel';
  const before = current(r, field);
  const ctx = [
    `Piece: ${kind}, from "${r.source_title}" (recipe ${r.recipe}).`,
    r.hook ? `On-screen hook: ${r.hook.replace(/\*/g, '')}` : '',
    r.title ? `Current title: ${r.title}` : '',
    r.caption ? `Current caption: ${r.caption}` : '',
    (r.hashtags || []).length ? `Current hashtags: ${(r.hashtags || []).map((t) => '#' + t).join(' ')}` : '',
    before && field === 'description' ? `Current description: ${before}` : '',
  ].filter(Boolean).join('\n');
  return {
    before,
    messages: [
      { role: 'system', content: `You write social copy for ${BRANDS[r.brand]?.voice || BRANDS[DEFAULT_BRAND].voice || BRANDS[r.brand]?.name || r.brand} Reply with the requested text only: no preamble, no quotes around it, no explanation.` },
      { role: 'user', content: `${ctx}\n\nUse the dan-seo skill (.claude/skills/dan-seo/SKILL.md), brand ${r.brand}, format ${r.format === '16x9' ? 'long' : 'short'}. Rewrite ONLY the ${field === 'caption' ? 'description (it is the Instagram/TikTok caption)' : field} - keep the other fields as they are - then run \`python3 .claude/skills/dan-seo/scripts/seo.py build draft.json\` and end your answer with its JSON on the last lines.${field === 'title' ? ' Include title_ideas, top3 and monk_titles in the draft.' : ''} If you cannot run the skill: ${RULES[field]}${hint ? `\nDirection from the reviewer: ${hint.slice(0, 500)}` : ''}` },
    ],
  };
}

export async function* regenStream(id: string, field: Field, hint: string): AsyncGenerator<string> {
  const { messages } = await regenPrompt(id, field, hint);
  yield* hermesStream(messages);
}

/**
 * Hermes runs the dan-seo skill and ends its answer with the JSON printed by `seo.py build`
 * ({title, description, hashtags, tags, title_ideas, top3, monk_titles}). Take the asked field from it;
 * if no JSON is found, the plain text is the new value.
 */
export function fromSeo(field: Field, text: string): { value: string | string[]; alternatives: string[] } {
  const nl = text.lastIndexOf('\n{');
  for (const s of [nl >= 0 ? nl + 1 : -1, text.indexOf('{')]) {
    if (s < 0) continue;
    const end = text.lastIndexOf('}');
    try {
      const j = JSON.parse(text.slice(s, end + 1)) as Record<string, unknown>;
      const raw = j[field === 'caption' ? 'description' : field];
      if (raw == null) continue;
      const alts = field === 'title'
        ? [...((j.top3 as { title: string }[] | undefined) || []).map((x) => x.title), ...((j.monk_titles as string[]) || []), ...((j.title_ideas as string[]) || [])]
        : [];
      return { value: clean(field, Array.isArray(raw) ? raw.join(' ') : String(raw)), alternatives: [...new Set(alts.filter(Boolean))].slice(0, 12) };
    } catch { /* not JSON from here */ }
  }
  return { value: clean(field, text), alternatives: [] };
}

/** Clean what the model wrote into the stored shape of the field. */
export function clean(field: Field, text: string): string | string[] {
  const t = text.trim().replace(/^["“']+|["”']+$/g, '').trim();
  if (field === 'hashtags') return normTags(t.split(/[\s,]+/).filter((w) => w.startsWith('#') || /^[a-z0-9_]+$/i.test(w))).slice(0, 12);
  if (field === 'tags') return t.replace(/\s*\n\s*/g, ', ').slice(0, 500);
  if (field === 'title') return t.split('\n')[0].slice(0, 100);
  return t.slice(0, field === 'caption' ? 2200 : 4900);
}

/** Save a field (regenerated or restored) on a piece still in review; keeps the old value in meta.text_versions. */
export async function saveText(id: string, field: Field, value: string | string[]): Promise<{ before: string; after: string }> {
  const r = await load(id);
  if (!FIELDS.includes(field)) throw new ActionError('unknown field', 400);
  if (!['ready', 'qa_failed', 'planned', 'fix_requested'].includes(r.status)) throw new ActionError(`piece is ${r.status}: edit it before approving`);
  const v = typeof value === 'string' ? clean(field, value) : normTags(value).slice(0, 30);
  const before = current(r, field);
  const versions = ((r.meta?.text_versions || {}) as Record<string, { v: string; at: string }[]>);
  const list = [{ v: before, at: new Date().toISOString() }, ...(versions[field] || [])].filter((x) => x.v).slice(0, 5);
  const meta = { ...(r.meta || {}), text_versions: { ...versions, [field]: list } } as Record<string, unknown>;
  if (field === 'description') meta.description = v as string;
  if (field === 'tags') meta.tags = v as string;
  await q(
    `UPDATE pieces SET title = $2, caption = $3, hashtags = $4, meta = $5, updated_at = now() WHERE id = $1`,
    [id, field === 'title' ? v : r.title, field === 'caption' ? v : r.caption, field === 'hashtags' ? v : r.hashtags || [], JSON.stringify(meta)],
  );
  return { before, after: Array.isArray(v) ? v.map((t) => '#' + t).join(' ') : v };
}

/** Use one of the writers' options (meta.copy.<writer>.titles|captions[i]) and count the pick for Reports. */
export async function pickCopy(id: string, field: 'title' | 'caption', writer: 'opus' | 'free', i: number) {
  const r = await load(id);
  const copy = (r.meta?.copy || {}) as Record<string, { titles?: string[]; captions?: string[]; hashtags?: string[] }>;
  const opts = copy[writer]?.[field === 'title' ? 'titles' : 'captions'] || [];
  if (!Number.isInteger(i) || !opts[i]) throw new ActionError('that option does not exist', 400);
  const out = await saveText(id, field, opts[i]);
  if (field === 'caption' && copy[writer]?.hashtags?.length) await saveText(id, 'hashtags', copy[writer]!.hashtags!.map((h) => h.replace(/^#/, '')));
  await q(
    `UPDATE pieces SET meta = coalesce(meta,'{}') || jsonb_build_object('copy', coalesce(meta->'copy','{}')
       || jsonb_build_object('picked', coalesce(meta->'copy'->'picked','{}') || jsonb_build_object($3::text, $2::jsonb))) WHERE id = $1`,
    [id, JSON.stringify({ writer, i, at: new Date().toISOString() }), field]);
  return out;
}

/** "Again": both writers write a fresh set on the next orchestrator tick. */
export async function recopy(id: string) {
  await q(`UPDATE pieces SET meta = coalesce(meta,'{}') - 'copy' WHERE id = $1 AND status = 'ready'`, [id]);
}
