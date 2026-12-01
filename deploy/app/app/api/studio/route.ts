import { ownBrand, scope } from '@/lib/scope';
import { createDraft, listStudio } from '@/lib/studio';
import { STORYLINES } from '@/lib/storylines';
import { draftCarousel, draftToSlides, drafterAvailable } from '@/lib/drafter';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// GET: storylines + drafts. POST {storyline, topic, brief?, ai?: boolean} -> new draft (Claude-written if ai).
export async function GET(req: Request) {
  return Response.json({ storylines: STORYLINES, drafts: await listStudio(scope(req, new URL(req.url).searchParams.get('brand'))), ai: drafterAvailable() });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { storyline?: string; topic?: string; brief?: string; ai?: boolean; brand?: string };
  const brand = ownBrand(req, b.brand || scope(req)[0]);
  if (!brand) return Response.json({ error: 'not your brand' }, { status: 403 });
  const storyline = b.storyline || STORYLINES[0].id;
  const topic = (b.topic || '').trim().slice(0, 200);
  try {
    if (b.ai) {
      if (!drafterAvailable()) return Response.json({ error: 'No writer connected: set ANTHROPIC_API_KEY or connect Hermes on the server' }, { status: 400 });
      const d = await draftCarousel({ storyline, brand, brief: [topic, b.brief || ''].filter(Boolean).join('\n\n') });
      const id = await createDraft(storyline, topic, draftToSlides(d, storyline), { title: d.title, hook: d.hook, caption: d.caption, hashtags: d.hashtags }, brand);
      return Response.json({ id });
    }
    return Response.json({ id: await createDraft(storyline, topic, undefined, undefined, brand) });
  } catch (e) {
    console.error('[studio]', e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
