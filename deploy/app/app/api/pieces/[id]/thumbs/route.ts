import { forbidden } from '@/lib/scope';
import { hermesConfigured } from '@/lib/hermes';
import { ActionError } from '@/lib/pieces';
import { thumbVariations, useThumb } from '@/lib/thumbs';

// POST /api/pieces/<id>/thumbs
//   {mode:'keep'}                         -> free variations
//   {mode:'plates', quote:true}           -> credit estimate only
//   {mode:'plates', confirm_credits:N}    -> generate (Dan tapped "Generate for ~N credits")
//   {use: key}                            -> set it as the piece's thumbnail
export const dynamic = 'force-dynamic';
export const maxDuration = 900;
const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const no = await forbidden(req, 'piece', id);
  if (no) return no;
  if (!UUID.test(id)) return Response.json({ error: 'bad id' }, { status: 400 });
  const b = (await req.json().catch(() => ({}))) as { mode?: string; quote?: boolean; confirm_credits?: number; use?: string; hint?: string };
  try {
    if (b.use) { await useThumb(id, String(b.use)); return Response.json({ ok: true }); }
    if (!hermesConfigured()) return Response.json({ error: 'Hermes is not connected' }, { status: 503 });
    const mode = b.mode === 'plates' ? 'plates' : 'keep';
    const n = Number(b.confirm_credits);
    const r = await thumbVariations(id, mode, { quote: !!b.quote, confirmCredits: Number.isFinite(n) && n > 0 && n <= 50 ? n : undefined, hint: b.hint });
    return Response.json(r, { status: r.error ? 502 : 200 });
  } catch (e) {
    if (e instanceof ActionError) return Response.json({ error: e.message }, { status: e.status });
    console.log('[thumbs]', (e as Error).message.slice(0, 200));
    return Response.json({ error: 'Hermes did not answer. Try again in a moment.' }, { status: 502 });
  }
}
