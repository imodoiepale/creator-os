import { forbidden } from '@/lib/scope';
import { autoImages, deleteDraft, getStudio, saveDraft, sendToReview } from '@/lib/studio';
import { draftCarousel, draftToSlides } from '@/lib/drafter';
import type { Slides } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
const UUID = /^[0-9a-f-]{36}$/i;

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const no = await forbidden(req, 'piece', id);
  if (no) return no;
  if (!UUID.test(id)) return Response.json({ error: 'bad id' }, { status: 400 });
  const p = await getStudio(id);
  return p ? Response.json(p) : Response.json({ error: 'not found' }, { status: 404 });
}

// PATCH {slides?, title?, hook?, caption?, hashtags?}
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const no = await forbidden(req, 'piece', id);
  if (no) return no;
  if (!UUID.test(id)) return Response.json({ error: 'bad id' }, { status: 400 });
  await saveDraft(id, await req.json());
  return Response.json(await getStudio(id));
}

// POST {action: 'images' | 'review' | 'delete' | 'rewrite', brief?}
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const no = await forbidden(req, 'piece', id);
  if (no) return no;
  if (!UUID.test(id)) return Response.json({ error: 'bad id' }, { status: 400 });
  const b = (await req.json().catch(() => ({}))) as { action?: string; brief?: string };
  try {
    switch (b.action) {
      case 'images':
        return Response.json({ filled: await autoImages(id), piece: await getStudio(id) });
      case 'review':
        await sendToReview(id);
        return Response.json({ ok: true });
      case 'delete':
        await deleteDraft(id);
        return Response.json({ ok: true });
      case 'rewrite': {
        const p = await getStudio(id);
        if (!p?.slides) return Response.json({ error: 'not found' }, { status: 404 });
        const d = await draftCarousel({ storyline: p.slides.storyline, brand: p.brand, brief: [p.title, p.hook, b.brief || ''].filter(Boolean).join('\n\n') });
        const slides: Slides = draftToSlides(d, p.slides.storyline);
        await saveDraft(id, { slides, title: d.title, hook: d.hook, caption: d.caption, hashtags: d.hashtags });
        return Response.json(await getStudio(id));
      }
      default:
        return Response.json({ error: 'unknown action' }, { status: 400 });
    }
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
