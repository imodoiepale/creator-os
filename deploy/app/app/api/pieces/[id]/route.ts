import { forbidden, scope } from '@/lib/scope';
import { ActionError, approve, reject, requestFix, retryPublish, undo } from '@/lib/pieces';
import type { ApproveBody, UndoToken } from '@/lib/types';
import { audit } from '@/lib/audit';
import { BLOCKED_MESSAGE, guardInput } from '@/lib/promptguard';
import { currentUser } from '@/lib/sessions';
import { FIELDS, pickCopy, recopy, saveText, type Field } from '@/lib/regen';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f-]{36}$/i;

// POST /api/pieces/<id>  body: {action:'approve', ...ApproveBody} | {action:'reject', reason} |
//                              {action:'fix', note} | {action:'undo', token} | {action:'retry'} | {action:'text', field, value}
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const no = await forbidden(req, 'piece', id);
  if (no) return no;
  if (!UUID.test(id)) return Response.json({ error: 'bad id' }, { status: 400 });
  const body = (await req.json().catch(() => ({}))) as { action?: string } & Record<string, unknown>;
  const audited = ['approve', 'reject', 'fix', 'undo', 'retry'].includes(String(body.action));
  const actor = audited ? await currentUser() : null;
  // fix notes go to Claude's refix plan: same injection guard as the Hermes chat
  if (body.action === 'fix' && !(await guardInput(String(body.note || ''), `fix:${id}`, actor)).ok) {
    return Response.json({ error: BLOCKED_MESSAGE }, { status: 422 });
  }
  if (audited) await audit(String(body.action), { actor, target: id });
  try {
    switch (body.action) {
      case 'approve': {
        // cross-posting is only to channels of brands this user owns ("<brand>:<platform>")
        const mine = scope(req);
        const ch = (body.channels as unknown[] | undefined) || [];
        if (ch.some((c) => !mine.includes(String(c).split(':')[0]))) return Response.json({ error: 'not your channel' }, { status: 403 });
      }
        return Response.json({ ok: true, undo: await approve(id, body as unknown as ApproveBody) });
      case 'reject':
        return Response.json({ ok: true, undo: await reject(id, String(body.reason || '')) });
      case 'fix':
        return Response.json({ ok: true, undo: await requestFix(id, String(body.note || '')) });
      case 'undo': {
        const t = body.token as UndoToken;
        if (!t || t.piece_id !== id) return Response.json({ error: 'bad undo token' }, { status: 400 });
        await undo(t);
        return Response.json({ ok: true });
      }
      case 'text': { // save a regenerated / restored field: {field, value}
        const f = String(body.field) as Field;
        if (!FIELDS.includes(f)) return Response.json({ error: 'unknown field' }, { status: 400 });
        const v = body.value;
        if (typeof v !== 'string' && !Array.isArray(v)) return Response.json({ error: 'value missing' }, { status: 400 });
        return Response.json({ ok: true, ...(await saveText(id, f, Array.isArray(v) ? v.map(String) : v)) });
      }
      case 'pick': { // use a writer's option: {field:'title'|'caption', writer:'opus'|'free', i}
        const f = body.field === 'title' ? 'title' : body.field === 'caption' ? 'caption' : null;
        const w = body.writer === 'opus' || body.writer === 'free' ? body.writer : null;
        if (!f || !w) return Response.json({ error: 'field and writer needed' }, { status: 400 });
        return Response.json({ ok: true, ...(await pickCopy(id, f, w, Number(body.i))) });
      }
      case 'recopy':
        await recopy(id);
        return Response.json({ ok: true });
      case 'retry':
        await retryPublish(id);
        return Response.json({ ok: true });
      default:
        return Response.json({ error: 'unknown action' }, { status: 400 });
    }
  } catch (e) {
    if (e instanceof ActionError) return Response.json({ error: e.message }, { status: e.status });
    console.error('[action]', e);
    return Response.json({ error: 'server error' }, { status: 500 });
  }
}
