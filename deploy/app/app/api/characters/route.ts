import { brandParam, DEFAULT_BRAND } from '@/lib/brands';
import { createCharacter, listCharacters, quote, Refused } from '@/lib/characters';
import { readJsonLimited } from '@/lib/security';

export const dynamic = 'force-dynamic';

// GET ?brand= -> characters (+ refs, loras) and the training quote for the default 3000 steps.
// POST {brand, name, trigger, kind, public_figure, rights, voice_id?} -> {id}
export async function GET(req: Request) {
  return Response.json({ characters: await listCharacters(brandParam(new URL(req.url).searchParams.get('brand'))), quote: quote(3000) });
}

export async function POST(req: Request) {
  const b = await readJsonLimited<Record<string, unknown>>(req, 8 * 1024);
  try {
    const id = await createCharacter({
      brand: brandParam(String(b.brand || '')) || DEFAULT_BRAND,
      name: String(b.name || '').trim().slice(0, 80),
      trigger: String(b.trigger || '').trim(),
      kind: b.kind === 'fictional' ? 'fictional' : 'real',
      public_figure: b.public_figure !== false,
      rights: b.rights === 'owned' || b.rights === 'licensed' ? b.rights : 'unclear',
      voice_id: typeof b.voice_id === 'string' ? b.voice_id.slice(0, 80) : null,
    });
    return Response.json({ id });
  } catch (e) {
    if (e instanceof Refused) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
