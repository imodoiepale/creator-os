import { DEFAULT_BRAND } from '@/lib/brands';
import { q } from './db';
import { BRANDS, type Brand } from './brands';
import { notify } from './notify';
import { getObject, putObject, storageMode } from './storage';
import { downloadImage, storyblocksConfigured } from './storyblocks';
import { renderSlidePng, type RenderOpts } from './carousel-render';
import { judge, measure, type SlideQa } from './carousel-qa';
import { PNG } from 'pngjs';
import { safeImageUrl } from './security';
import jpeg from 'jpeg-js';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { SLIDE_LAYOUTS, type Slide, type Slides, type ThemeId } from './types';

// Carousel pipeline (format 4x5). The app renders slides itself (no GPU bundle):
//   planned 4x5 piece with slides  -> license Storyblocks images -> render PNGs -> R2 -> status 'ready'
// R2 keys per CONTRACTS: pieces/<id>/slide-<n>.png ; licensed backgrounds: pieces/<id>/img-<n>.jpg

const previewCache = new Map<string, string>();
async function remoteDataUri(raw: string): Promise<string | null> {
  // slide JSON is written by Claude and by the Studio: only the Storyblocks preview CDN may be fetched,
  // never an internal service or a metadata address (deploy/SECURITY.md F9)
  const url = safeImageUrl(raw);
  if (!url) return null;
  const hit = previewCache.get(url);
  if (hit) return hit;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15_000), redirect: 'error' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const type = r.headers.get('content-type') || 'image/jpeg';
      if (!/^image\/(jpeg|png|webp)$/i.test(type.split(';')[0].trim()) || Number(r.headers.get('content-length') || 0) > 15e6) return null;
      const uri = `data:${type.split(';')[0].trim()};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
      if (previewCache.size > 60) previewCache.delete(previewCache.keys().next().value!);
      previewCache.set(url, uri);
      return uri;
    } catch (e) {
      if (i === 2) console.log('[carousel] preview image failed', (e as Error).message);
      await new Promise((ok) => setTimeout(ok, 400 * (i + 1)));
    }
  }
  return null;
}

export const mcpKey = (id: string | number) => `storyblocks/image/${String(id).replace(/[^0-9a-zA-Z_-]/g, '')}.jpg`;
export const sbCacheKey = (id: string | number) => `storyblocks/images/${String(id).replace(/[^0-9a-zA-Z_-]/g, '')}.jpg`;

const HANDLE = (brand?: Brand) => (brand && brand !== DEFAULT_BRAND && BRANDS[brand] ? BRANDS[brand].handle : process.env.CAROUSEL_HANDLE || BRANDS[DEFAULT_BRAND].handle);

export function pointNumbers(slides: Slide[]): Map<number, number> {
  const m = new Map<number, number>();
  let k = 0;
  for (const s of slides) if (s.layout === 'point') m.set(s.n, ++k);
  return m;
}

const IMAGE_KEY = /^(storyblocks\/images?\/[0-9A-Za-z_-]{1,40}\.jpg|pieces\/[0-9a-f-]{36}\/img-\d{1,2}\.jpg)$/;
const SLIDE_KEY = /^pieces\/[0-9a-f-]{36}\/slide-\d{1,2}\.png$/;

export function normalizeSlides(input: Slides): Slides {
  const slides = (input.slides || []).slice(0, 10).map((s, i) => ({
    ...s,
    n: i + 1,
    text: String(s.text || '').slice(0, 400),
    sub: s.sub ? String(s.sub).slice(0, 900) : undefined,
    layout: SLIDE_LAYOUTS.includes(s.layout) ? s.layout : 'story',
    art: s.art && DM_ART.includes(s.art) ? s.art : undefined,
    // keys and URLs here are untrusted (model output / Studio edits): keep only the shapes we write ourselves
    preview_url: safeImageUrl(s.preview_url) ?? undefined,
    image_key: typeof s.image_key === 'string' && IMAGE_KEY.test(s.image_key) ? s.image_key : undefined,
    png_key: typeof s.png_key === 'string' && SLIDE_KEY.test(s.png_key) ? s.png_key : undefined,
    storyblocks_id: s.storyblocks_id != null && /^\d{1,12}$/.test(String(s.storyblocks_id)) ? s.storyblocks_id : undefined,
  }));
  const out: Slides = { ...input, slides };
  if (input.theme !== 'dan' && input.theme !== 'depthme' && input.theme !== 'james') delete out.theme;
  if (input.aspect !== '3x4' && input.aspect !== '4x5') delete out.aspect;
  return out;
}

/** pieces.slides.theme, else the piece's brand. */
export const themeFor = (slides: Slides | null | undefined, brand?: Brand | null): ThemeId =>
  slides?.theme === 'dan' || slides?.theme === 'depthme' || slides?.theme === 'james' ? slides.theme
    : (((brand && BRANDS[brand]) as { theme?: ThemeId } | undefined)?.theme || (brand === 'depthme' || brand === 'james' ? brand : 'dan'));

// DepthMe's own guide art (licensed with the app, copied from the depthme-daily-10 templates). DepthMe slides
// without a Storyblocks image use it, cycling like dm-carousel-mood's default "arts" list.
export const DM_ART = ['night_reflection', 'shadow_work', 'inner_journal', 'vision_quest', 'splash-first-page-sunset-moon', 'morning_intention'];
const artCache = new Map<string, string>();
let grainP: Promise<string | null> | null = null;
/** Film-grain tile for mood slides (same file as the dm-carousel-mood template). */
export function grainUri(): Promise<string | null> {
  grainP ||= readFile(path.join(process.cwd(), 'assets', 'depthme', 'grain.png'))
    .then((b) => `data:image/png;base64,${b.toString('base64')}`)
    .catch(() => null);
  return grainP;
}
async function artUri(name: string): Promise<string | null> {
  if (artCache.has(name)) return artCache.get(name)!;
  try {
    const b = await readFile(path.join(process.cwd(), 'assets', 'depthme', 'art', `${name}.jpg`));
    const uri = `data:image/jpeg;base64,${b.toString('base64')}`;
    artCache.set(name, uri);
    return uri;
  } catch {
    return null;
  }
}

/** Background for a slide. final=true licenses the Storyblocks image (once) and embeds it. */
async function background(pieceId: string, s: Slide, final: boolean, theme: ThemeId = 'dan'): Promise<{ src: string | null; image_key?: string | null }> {
  const bg = await photo(pieceId, s, final);
  if (bg.src || theme !== 'depthme' || s.layout === 'cta') return bg;
  return { src: await artUri(s.art || DM_ART[(s.n - 1) % DM_ART.length]) };
}

async function photo(pieceId: string, s: Slide, final: boolean): Promise<{ src: string | null; image_key?: string | null }> {
  if (s.image_key) {
    try {
      const b = await getObject(s.image_key);
      return { src: `data:image/jpeg;base64,${b.toString('base64')}`, image_key: s.image_key };
    } catch {}
  }
  if (s.storyblocks_id) {
    // One licensed copy per Storyblocks image id, shared by every carousel and every re-render,
    // so an image is never licensed twice (refixes, Studio edits, the same photo in two posts).
    // storyblocks/image/<id>.jpg is what the keyless broker stores from an MCP download link (planner path);
    // storyblocks/images/<id>.jpg is the app's own API download. Either one, already in R2, wins over the API.
    const key = sbCacheKey(s.storyblocks_id);
    for (const k of [mcpKey(s.storyblocks_id), key]) {
      try {
        const b = await getObject(k);
        return { src: `data:image/jpeg;base64,${b.toString('base64')}`, image_key: k };
      } catch {}
    }
    if (final && storyblocksConfigured()) {
      const img = await downloadImage(s.storyblocks_id);
      await putObject(key, img, 'image/jpeg');
      return { src: `data:image/jpeg;base64,${img.toString('base64')}`, image_key: key };
    }
  }
  if (final && s.storyblocks_id && storageMode() === 'r2') {
    throw new Error(`Storyblocks image ${s.storyblocks_id} is not in R2 (storyblocks/image/<id>.jpg) and the API keys are not set: fetch it via the MCP + autopilot.py sb-fetch --kind image --url`);
  }
  // Drafts (and local testing): the watermarked preview, fetched here (retry + cache) and inlined.
  return { src: s.preview_url ? await remoteDataUri(s.preview_url) : null };
}

export async function renderOne(pieceId: string, slides: Slides, n: number, final = false, brand?: Brand): Promise<Buffer> {
  const s = slides.slides.find((x) => x.n === n);
  if (!s) throw new Error('no such slide');
  const theme = themeFor(slides, brand);
  const bg = await background(pieceId, s, final, theme);
  const o: RenderOpts = { total: slides.slides.length, series: slides.series, handle: HANDLE(brand), theme, aspect: slides.aspect, image: bg.src, pointNo: pointNumbers(slides.slides).get(n), dim: s.dim || 0, grain: s.layout === 'mood' ? await grainUri() : null };
  return renderSlidePng(s, o);
}

/** Render every slide for real, QA it, store PNGs + thumb.jpg, record keys and pieces.qa. */
export async function renderCarousel(pieceId: string): Promise<{ slides: Slides; pass: boolean }> {
  const [row] = await q<{ slides: Slides; brand: Brand }>(`SELECT slides, brand FROM pieces WHERE id=$1 AND format='4x5'`, [pieceId]);
  if (!row?.slides?.slides?.length) throw new Error('carousel has no slides');
  const slides = normalizeSlides(row.slides);
  const pn = pointNumbers(slides.slides);
  const theme = themeFor(slides, row.brand);
  const results: SlideQa[] = [];
  let cover: Buffer | null = null;
  for (const s of slides.slides) {
    const bg = await background(pieceId, s, true, theme);
    if (bg.image_key && bg.image_key !== s.image_key) {
      s.image_key = bg.image_key; // licensed: save right away so a later failure never re-licenses it
      await q(`UPDATE pieces SET slides=$2 WHERE id=$1`, [pieceId, JSON.stringify(slides)]);
    }
    const base: RenderOpts = { total: slides.slides.length, series: slides.series, handle: HANDLE(row.brand), theme, aspect: slides.aspect, image: bg.src, pointNo: pn.get(s.n), grain: s.layout === 'mood' ? await grainUri() : null };
    let png: Buffer | null = null;
    let qa: SlideQa | null = null;
    // Too bright behind the text? Darken the photo (0.25, then 0.45) and measure again.
    for (const dim of [s.dim || 0, 0.25, 0.45].filter((v, i, a) => a.indexOf(v) === i && v >= (s.dim || 0))) {
      const o = { ...base, dim };
      const full = await renderSlidePng(s, o);
      const hidden = await renderSlidePng(s, { ...o, hideMain: true });
      png = full;
      qa = judge(s, measure(full, hidden, s.layout, theme), dim, slides.aspect);
      if (!qa.issues.some((i) => i.startsWith('text hard to read'))) break; // darkening only fixes contrast
    }
    if (qa!.dim) s.dim = qa!.dim;
    results.push(qa!);
    s.png_key = `pieces/${pieceId}/slide-${s.n}.png`;
    await putObject(s.png_key, png!, 'image/png');
    if (s.n === 1) cover = png;
  }
  const thumbKey = `pieces/${pieceId}/thumb.jpg`;
  if (cover) {
    const img = PNG.sync.read(cover);
    await putObject(thumbKey, Buffer.from(jpeg.encode({ data: img.data, width: img.width, height: img.height }, 85).data), 'image/jpeg');
  }
  slides.rendered_at = new Date().toISOString();
  const pass = results.every((r) => r.ok);
  const qa = {
    pass,
    renderer: 'app',
    checked_at: slides.rendered_at,
    issues: results.flatMap((r) => r.issues.map((i) => `slide ${r.n}: ${i}`)),
    slides: results,
  };
  await q(
    `UPDATE pieces SET slides=$2, thumb_key=$3, qa = coalesce(qa,'{}'::jsonb) - 'render_error' - 'render_retry_at' || $4::jsonb, updated_at=now() WHERE id=$1`,
    [pieceId, JSON.stringify(slides), thumbKey, JSON.stringify(qa)],
  );
  return { slides, pass };
}

/** Worker step: planned carousels from the autopilot planner (or Studio "send to review") -> ready. */
export async function renderPlannedCarousels(limit = 3): Promise<number> {
  const rows = await q<{ id: string }>(
    `SELECT id FROM pieces WHERE status='planned' AND format='4x5' AND slides IS NOT NULL
       AND updated_at < now() - interval '15 seconds'
       AND coalesce(qa->>'studio_draft','false') <> 'true'
       AND coalesce((qa->>'render_retry_at')::timestamptz, '-infinity'::timestamptz) <= now()
     ORDER BY updated_at LIMIT $1`,
    [limit],
  );
  let n = 0;
  for (const r of rows) {
    try {
      const { pass } = await renderCarousel(r.id);
      await q(`UPDATE pieces SET status=$2, updated_at=now() WHERE id=$1 AND status='planned'`, [r.id, pass ? 'ready' : 'qa_failed']);
      n++;
      console.log('[carousel] rendered', r.id, pass ? 'ready' : 'qa_failed');
      if (!pass) await onQaFailed(r.id);
    } catch (e) {
      console.error('[carousel] render failed', r.id, (e as Error).message);
      await q(`UPDATE pieces SET qa = coalesce(qa,'{}'::jsonb) || jsonb_build_object('render_error', $2::text, 'render_retry_at', (now() + interval '10 minutes')::text) WHERE id=$1`, [r.id, (e as Error).message]);
    }
  }
  return n;
}

async function onQaFailed(id: string) {
  const [p] = await q<{ title: string | null; brand: string; qa: { issues?: string[] } }>(`SELECT title, brand, qa FROM pieces WHERE id=$1`, [id]);
  await notify(`Carousel QA failed: "${p?.title || id}"\n${(p?.qa?.issues || []).slice(0, 4).join('\n')}\nFix it in the app: Create tab.`, { brand: p?.brand });
}

/** TikTok photo mode shows 9:16 and covers the bottom ~420 px (caption, buttons): each rendered 4:5/3:4 slide is
 *  placed on a 1080x1920 canvas in its own background colour, top at y 150, so nothing sits under TikTok's UI.
 *  Returns the storage keys pieces/<id>/tt-slide-<n>.png. */
export async function tiktokSlides(pieceId: string, slides: Slides): Promise<string[]> {
  const keys: string[] = [];
  for (const s of slides.slides.slice(0, 10)) {
    if (!s.png_key) continue;
    const src = PNG.sync.read(await getObject(s.png_key));
    const out = new PNG({ width: 1080, height: 1920 });
    const [r, g, b] = [src.data[0], src.data[1], src.data[2]]; // the slide's own corner colour
    for (let i = 0; i < out.data.length; i += 4) { out.data[i] = r; out.data[i + 1] = g; out.data[i + 2] = b; out.data[i + 3] = 255; }
    PNG.bitblt(src, out, 0, 0, Math.min(src.width, 1080), Math.min(src.height, 1920 - 150), 0, 150);
    const key = `pieces/${pieceId}/tt-slide-${s.n}.png`;
    await putObject(key, PNG.sync.write(out), 'image/png');
    keys.push(key);
  }
  return keys;
}
