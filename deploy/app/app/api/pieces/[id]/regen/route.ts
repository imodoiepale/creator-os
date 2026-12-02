import { forbidden } from '@/lib/scope';
import { hermesConfigured } from '@/lib/hermes';
import { ActionError } from '@/lib/pieces';
import { FIELDS, fromSeo, regenPrompt, type Field } from '@/lib/regen';
import { hermesStream } from '@/lib/hermes';
import { BLOCKED_MESSAGE, guardInput } from '@/lib/promptguard';
import { currentUser } from '@/lib/sessions';

// POST /api/pieces/<id>/regen {field, hint?} -> text/plain stream of the new text, written by Hermes.
// Nothing is saved here: the phone shows old vs new and saves with {action:'text'} (old kept for undo).
// The last line of the stream is "\u0000" + JSON {value} with the cleaned value (what "Use it" saves).
export const dynamic = 'force-dynamic';
export const maxDuration = 120;
const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const no = await forbidden(req, 'piece', id);
  if (no) return no;
  if (!UUID.test(id)) return Response.json({ error: 'bad id' }, { status: 400 });
  if (!hermesConfigured()) return Response.json({ error: 'Hermes is not connected (HERMES_API_URL / HERMES_API_KEY on the server)' }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as { field?: string; hint?: string };
  const field = String(b.field) as Field;
  if (!FIELDS.includes(field)) return Response.json({ error: 'unknown field' }, { status: 400 });
  const hint = String(b.hint || '').slice(0, 2000);
  if (hint && !(await guardInput(hint, `regen:${id}`, await currentUser())).ok) return Response.json({ error: BLOCKED_MESSAGE }, { status: 422 });
  let messages;
  try {
    ({ messages } = await regenPrompt(id, field, hint));
  } catch (e) {
    if (e instanceof ActionError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(c) {
      let all = '';
      try {
        for await (const chunk of hermesStream(messages, undefined, { kind: 'regen', piece_id: id })) {
          all += chunk;
          c.enqueue(enc.encode(chunk));
        }
        c.enqueue(enc.encode('\u0000' + JSON.stringify(fromSeo(field, all))));
      } catch (e) {
        console.log('[regen]', (e as Error).message.slice(0, 200));
        c.enqueue(enc.encode('\u0000' + JSON.stringify({ error: 'Hermes did not answer. Try again in a moment.' })));
      }
      c.close();
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' } });
}
