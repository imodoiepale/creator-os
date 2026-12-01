import { forbidden } from '@/lib/scope';
import { q } from '@/lib/db';
import { normalizeSlides, renderOne } from '@/lib/carousel';
import { isSlideKey } from '@/lib/security';
import { getObject } from '@/lib/storage';
import type { Slides } from '@/lib/types';

// GET /api/carousel/<piece>/slide/<n>[?live=1] -> PNG. Rendered slides come from storage; drafts (or ?live)
// render on the fly with the watermarked Storyblocks preview, so the Studio shows exactly what will post.
export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await ctx.params;
  const no = await forbidden(req, 'piece', id);
  if (no) return no;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response('bad id', { status: 400 });
  const [row] = await q<{ slides: Slides | null; brand: string }>(`SELECT slides, brand FROM pieces WHERE id=$1`, [id]);
  const slides = row?.slides ? normalizeSlides(row.slides) : null;
  const num = Number(n);
  const s = slides?.slides?.find((x) => x.n === num);
  if (!slides || !s) return new Response('not found', { status: 404 });
  const live = new URL(req.url).searchParams.has('live');
  if (!live && isSlideKey(s.png_key, id) && slides.rendered_at) {
    try {
      const png = await getObject(s.png_key as string);
      return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=300' } });
    } catch {}
  }
  const png = await renderOne(id, slides, num, false, row.brand);
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' } });
}
