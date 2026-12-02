import { forbidden, requestUser, scope } from '@/lib/scope';
import { can } from '@/lib/team';
import { q } from '@/lib/db';
import { notify, pieceLink } from '@/lib/notify';
import { ActionError, approve, editorAct, reject, requestFix, retryPublish, undo } from '@/lib/pieces';
import type { ApproveBody, UndoToken } from '@/lib/types';
import { audit } from '@/lib/audit';
import { BLOCKED_MESSAGE, guardInput } from '@/lib/promptguard';
import { currentUser } from '@/lib/sessions';
import { FIELDS, pickCopy, recopy, saveText, type Field } from '@/lib/regen';

export const dynamic = 'force-dynamic';

/** WhatsApp only once the 5 s Undo window is over and the piece is still in that state. */
function afterUndo(id: string, status: string, send: () => Promise<unknown>) {
  setTimeout(() => {
    q<{ status: string }>(`SELECT status FROM pieces WHERE id=$1`, [id])
      .then(([r]) => (r?.status === status ? send() : null)).catch(() => {});
  }, 8000);
}
const UUID = /^[0-9a-f-]{36}$/i;

// POST /api/pieces/<id>  body: {action:'approve', ...ApproveBody} | {action:'reject', reason} |
//                              {action:'fix', note} | {action:'undo', token} | {action:'retry'} | {action:'text', field, value}
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const no = await forbidden(req, 'piece', id);
  if (no) return no;
  if (!UUID.test(id)) return Response.json({ error: 'bad id' }, { status: 400 });
  const body = (await req.json().catch(() => ({}))) as { action?: string } & Record<string, unknown>;
  // roles (lib/team.ts): owners approve / reject; editors drop or send a rejected piece to Claude
  const user = requestUser(req);
  const [pc] = await q<{ brand: string; title: string | null; hook: string | null }>(`SELECT brand, title, hook FROM pieces WHERE id=$1`, [id]);
  const need = ['approve', 'reject'].includes(String(body.action)) ? 'owner' : ['drop', 'send'].includes(String(body.action)) ? 'editor' : null;
  if (need && !can(user, pc.brand, need)) return Response.json({ error: `only the account's ${need} can do that` }, { status: 403 });
  const label = `"${(pc.title || pc.hook || 'Untitled').slice(0, 80)}"`;
  const audited = ['approve', 'reject', 'fix', 'undo', 'retry', 'drop', 'send'].includes(String(body.action));
  const actor = audited ? await currentUser() : null;
  // fix notes go to Claude's refix plan: same injection guard as the Hermes chat
  if ((body.action === 'fix' || body.action === 'send') && !(await guardInput(String(body.note || ''), `fix:${id}`, actor)).ok) {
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
      {
        const t = await approve(id, body as unknown as ApproveBody, user);
        afterUndo(id, 'approved', () => notify(`✅ Approved by ${user}: ${label}${t.scheduled_at ? ` · goes out ${new Date(t.scheduled_at).toUTCString().slice(0, 22)} UTC` : ''}
${pieceLink(id)}`, { brand: pc.brand, dedupeKey: `appr:${id}` }));
        return Response.json({ ok: true, undo: t });
      }
      case 'reject': {
        const t = await reject(id, String(body.reason || ''), user);
        afterUndo(id, 'rejected', () => notify(`❌ Rejected by ${user}: ${label}
Reason: ${String(body.reason || 'no reason given').slice(0, 400)}
Editor: open your inbox to fix or drop it: ${pieceLink(id, 'inbox')}`, { brand: pc.brand, dedupeKey: `rej:${id}` }));
        return Response.json({ ok: true, undo: t });
      }
      case 'drop':
      case 'send': {
        await editorAct(id, body.action, String(body.note || ''), user);
        if (body.action === 'send') void notify(`🛠 ${user} sent ${label} to Claude with fix notes. It comes back to review when it is re-rendered.`, { brand: pc.brand, dedupeKey: `send:${id}` });
        return Response.json({ ok: true });
      }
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
