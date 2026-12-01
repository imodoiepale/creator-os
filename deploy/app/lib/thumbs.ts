import { q } from './db';
import { hermesChat } from './hermes';
import { ActionError } from './pieces';
import { mediaUrl } from './storage';

// Thumbnail variations for long-form pieces, made by Hermes with the dan-thumbnails skill.
//   keep   : 2-3 variations on the video's own frames ("keep" background). Free.
//   plates : Higgsfield background plates. Costs credits: first a quote (nothing generated), then only after
//            Dan taps "Generate for ~N credits" does the app ask again with confirm_credits = N.
// Hermes uploads each PNG/JPG to storage under pieces/<id>/thumb-v<n>.jpg and ends its answer with JSON:
//   {"variations":[{"key":"pieces/<id>/thumb-v1.jpg","label":"..."}], "credits_used": 0}   or for a quote
//   {"quote":{"credits": 6, "plates": 3, "model": "gpt_image_2_6 16:9 high 2k"}}
// "Use this one" sets pieces.thumb_key (the previous key is kept in meta.thumb_versions).

type Row = { id: string; brand: string; format: string; status: string; title: string | null; hook: string | null; video_key: string | null; thumb_key: string | null; meta: Record<string, unknown> | null; source_title: string };
export type ThumbReply = { variations?: { key: string; label?: string; url?: string | null }[]; credits_used?: number; quote?: { credits: number; plates?: number; model?: string }; error?: string };

async function load(id: string): Promise<Row> {
  const [r] = await q<Row>(`SELECT p.id, p.brand, p.format, p.status, p.title, p.hook, p.video_key, p.thumb_key, p.meta, s.title AS source_title
    FROM pieces p JOIN sources s ON s.id = p.source_id WHERE p.id=$1`, [id]);
  if (!r) throw new ActionError('piece not found', 404);
  if (r.format !== '16x9') throw new ActionError('thumbnails are for long-form videos', 400);
  if (!r.video_key) throw new ActionError('this piece has no video yet', 400);
  return r;
}
const lastJson = (t: string): ThumbReply => {
  for (let s = t.lastIndexOf('{'); s >= 0; s = t.lastIndexOf('{', s - 1)) {
    try { return JSON.parse(t.slice(s, t.lastIndexOf('}') + 1)) as ThumbReply; } catch { /* keep looking */ }
  }
  return { error: 'Hermes did not return the variations' };
};

export async function thumbVariations(id: string, mode: 'keep' | 'plates', opts: { quote?: boolean; confirmCredits?: number; hint?: string }): Promise<ThumbReply> {
  const r = await load(id);
  const base = `Use the dan-thumbnails skill (.claude/skills/dan-thumbnails/SKILL.md) for piece ${r.id} (brand ${r.brand}): "${r.title || r.hook || r.source_title}", video in storage at ${r.video_key}.`;
  let ask: string;
  if (mode === 'keep') {
    ask = `${base} Make 3 variations with the free "keep" background (frames from the video, no Higgsfield). Upload each to storage as pieces/${r.id}/thumb-v<n>.jpg and end with JSON {"variations":[{"key":"...","label":"..."}],"credits_used":0}.`;
  } else if (opts.quote || !opts.confirmCredits) {
    ask = `${base} QUOTE ONLY, generate nothing: how many Higgsfield credits would 3 background-plate variations cost (gpt_image_2_6, 16:9, high, 2k)? End with JSON {"quote":{"credits":N,"plates":3,"model":"..."}}.`;
  } else {
    ask = `${base} Dan approved up to ${opts.confirmCredits} Higgsfield credits in the app for 3 background-plate variations (gpt_image_2_6, 16:9, high, 2k). Do not spend more than that. Build the variations, upload each as pieces/${r.id}/thumb-v<n>.jpg and end with JSON {"variations":[...],"credits_used":N}.`;
  }
  if (opts.hint) ask += `\nDirection from Dan: ${opts.hint.slice(0, 300)}`;
  const reply = lastJson(await hermesChat([{ role: 'user', content: ask }], undefined, 15 * 60_000));
  if (reply.variations) {
    reply.variations = await Promise.all(reply.variations.filter((v) => v.key?.startsWith(`pieces/${r.id}/`)).map(async (v) => ({ ...v, url: await mediaUrl(v.key) })));
  }
  return reply;
}

export async function useThumb(id: string, key: string): Promise<void> {
  const r = await load(id);
  if (!key.startsWith(`pieces/${id}/`) || !/\.(jpe?g|png)$/i.test(key)) throw new ActionError('bad thumbnail key', 400);
  const versions = [r.thumb_key, ...(((r.meta?.thumb_versions as string[]) || []))].filter(Boolean).slice(0, 6);
  await q(`UPDATE pieces SET thumb_key=$2, meta = coalesce(meta,'{}'::jsonb) || $3::jsonb, updated_at=now() WHERE id=$1`, [id, key, JSON.stringify({ thumb_versions: versions })]);
}
