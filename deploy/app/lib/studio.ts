import type { Scope } from './scope';
import { DEFAULT_BRAND } from '@/lib/brands';
import { q } from './db';
import { mediaUrl } from './storage';
import { searchImages, storyblocksConfigured } from './storyblocks';
import { normalizeSlides } from './carousel';
import { storylineById, STORYLINES } from './storylines';
import { normTags, type Slides } from './types';
import { BRANDS, type Brand } from './brands';

// Carousel Studio: drafts are 4x5 pieces with status 'planned' and qa.studio_draft=true (the render
// worker skips them). "Send to review" clears the flag; the worker renders them and sets 'ready'.

export interface StudioPiece {
  id: string; brand: Brand; title: string | null; hook: string | null; caption: string | null; hashtags: string[];
  status: string; slides: Slides | null; draft: boolean; render_error: string | null; source_title: string; updated_at: string;
  qa_issues: string[] | null; qa_slides: { n: number; ok: boolean; issues: string[] }[] | null;
  thumb_url: string | null;
}

export async function studioSourceId(brand: Brand = DEFAULT_BRAND): Promise<string> {
  const [s] = await q<{ id: string }>(
    `INSERT INTO sources (drive_file_id, title, kind, status, brand) VALUES ($1, $2, 'studio', 'done', $3)
     ON CONFLICT (drive_file_id) DO UPDATE SET updated_at = sources.updated_at RETURNING id`,
    [brand === DEFAULT_BRAND ? 'app-carousel-studio' : `app-carousel-studio-${brand}`, brand === DEFAULT_BRAND ? 'Carousel Studio' : `${BRANDS[brand].name} Studio`, brand],
  );
  return s.id;
}

const COLS = `p.id, p.brand, p.title, p.hook, p.caption, coalesce(p.hashtags,'{}') AS hashtags, p.status, p.slides, p.thumb_key, p.updated_at,
  coalesce(p.qa->>'studio_draft','false') = 'true' AS draft, p.qa->>'render_error' AS render_error, s.title AS source_title,
  CASE WHEN p.status = 'qa_failed' THEN p.qa->'issues' END AS qa_issues, CASE WHEN p.status = 'qa_failed' THEN p.qa->'slides' END AS qa_slides`;

export async function listStudio(brand: Scope): Promise<StudioPiece[]> {
  const rows = await q<StudioPiece & { thumb_key: string | null }>(
    `SELECT ${COLS} FROM pieces p JOIN sources s ON s.id = p.source_id
     WHERE p.format='4x5' AND p.status IN ('planned','fix_requested','qa_failed') AND (p.brand = ANY($1::text[]))
     ORDER BY p.updated_at DESC LIMIT 100`,
    [brand],
  );
  return Promise.all(rows.map(async ({ thumb_key, ...r }) => ({ ...r, thumb_url: await mediaUrl(thumb_key) })));
}

export async function getStudio(id: string): Promise<StudioPiece | null> {
  const [r] = await q<StudioPiece & { thumb_key: string | null }>(`SELECT ${COLS} FROM pieces p JOIN sources s ON s.id = p.source_id WHERE p.id=$1 AND p.format='4x5'`, [id]);
  if (!r) return null;
  const { thumb_key, ...rest } = r;
  return { ...rest, thumb_url: await mediaUrl(thumb_key) };
}

export function skeleton(storylineId: string, topic: string): Slides {
  const sl = storylineById(storylineId) || STORYLINES[0];
  return {
    storyline: sl.id,
    series: '',
    slides: sl.slides.map((s, i) => ({ n: i + 1, layout: s.layout, text: i === 0 ? topic || sl.hookFormulas[0] : s.job, sub: '', image_query: '' })),
  };
}

export async function createDraft(storyline: string, topic: string, slides?: Slides, meta?: { title?: string; hook?: string; caption?: string; hashtags?: string[] }, brand: Brand = DEFAULT_BRAND): Promise<string> {
  const src = await studioSourceId(brand);
  const s = normalizeSlides(slides || skeleton(storyline, topic));
  const [row] = await q<{ id: string }>(
    `INSERT INTO pieces (source_id, format, recipe, title, hook, caption, hashtags, status, platforms, slides, qa, brand)
     VALUES ($1,'4x5','dan-carousel',$2,$3,$4,$5,'planned','{instagram,tiktok}',$6,'{"studio_draft":true}',$7) RETURNING id`,
    [src, meta?.title || topic || 'New carousel', meta?.hook || s.slides[0]?.text || topic, meta?.caption || '', normTags(meta?.hashtags || []), JSON.stringify(s), brand],
  );
  return row.id;
}

export async function saveDraft(id: string, b: { slides?: Slides; title?: string; hook?: string; caption?: string; hashtags?: string[] }): Promise<void> {
  const slides = b.slides ? normalizeSlides({ ...b.slides, rendered_at: null }) : null;
  await q(
    `UPDATE pieces SET slides = coalesce($2::jsonb, slides), title = coalesce($3, title), hook = coalesce($4, hook),
       caption = coalesce($5, caption), hashtags = coalesce($6, hashtags), updated_at = now()
     WHERE id=$1 AND format='4x5' AND status IN ('planned','fix_requested','qa_failed')`,
    [id, slides ? JSON.stringify(slides) : null, b.title ?? null, b.hook ?? null, b.caption ?? null, b.hashtags ? normTags(b.hashtags) : null],
  );
}

/** Fill empty backgrounds with the first Storyblocks result for each slide's image_query (free search). */
export async function autoImages(id: string): Promise<number> {
  const p = await getStudio(id);
  if (!p?.slides) return 0;
  if (!storyblocksConfigured()) throw new Error('Storyblocks keys are not set on the server');
  let n = 0;
  const used = new Set(p.slides.slides.map((s) => String(s.storyblocks_id || '')));
  for (const s of p.slides.slides) {
    if (s.storyblocks_id || s.layout === 'cta') continue;
    const query = s.image_query || p.hook || p.title || 'meditation';
    const res = await searchImages(query, { perPage: 8 });
    const pick = res.find((r) => !used.has(String(r.id)));
    if (pick) {
      s.storyblocks_id = pick.id;
      s.preview_url = pick.preview_url;
      used.add(String(pick.id));
      n++;
    }
  }
  await saveDraft(id, { slides: p.slides });
  return n;
}

export async function sendToReview(id: string): Promise<void> {
  await q(
    `UPDATE pieces SET status='planned', qa = coalesce(qa,'{}'::jsonb) - 'studio_draft' - 'render_error' - 'render_retry_at' - 'pass' - 'issues' - 'slides',
       slides = jsonb_set(slides, '{rendered_at}', 'null'::jsonb), updated_at = now() - interval '20 seconds'
     WHERE id=$1 AND format='4x5' AND status IN ('planned','fix_requested','qa_failed')`,
    [id],
  );
}

export async function deleteDraft(id: string): Promise<void> {
  await q(`DELETE FROM pieces WHERE id=$1 AND format='4x5' AND status='planned' AND coalesce(qa->>'studio_draft','false')='true'`, [id]);
}
