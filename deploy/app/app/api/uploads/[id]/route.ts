import { gate } from '@/lib/gate';
import { forbidden } from '@/lib/scope';
import { abortUpload, setPairLag, completeUpload, CHUNK, putPart, signParts, UploadGone, UploadRefused } from '@/lib/uploads';
import { readJsonLimited } from '@/lib/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
const UUID = /^[0-9a-f-]{36}$/i;

// GET ?from=1&to=10 -> presigned R2 part URLs (direct upload) ; PUT ?n=<part> raw bytes (<= 8 MB, fallback
// through the app) ; POST {action:'complete', parts, etags?: {n: etag}} | {action:'abort'}
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const no = (await gate(req)) || (await forbidden(req, 'source', id));
  if (no) return no;
  const u = new URL(req.url);
  if (!UUID.test(id)) return Response.json({ error: 'bad id' }, { status: 400 });
  try {
    return Response.json({ urls: await signParts(id, Number(u.searchParams.get('from') || 1), Number(u.searchParams.get('to') || 1)) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: e instanceof UploadGone ? 410 : e instanceof UploadRefused ? 400 : 500 });
  }
}

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const no = (await gate(req)) || (await forbidden(req, 'source', id));
  if (no) return no;
  const n = Number(new URL(req.url).searchParams.get('n'));
  if (!UUID.test(id) || !Number.isInteger(n)) return Response.json({ error: 'bad request' }, { status: 400 });
  if (Number(req.headers.get('content-length') || 0) > CHUNK + 1024) return Response.json({ error: 'bad chunk size' }, { status: 413 });
  const body = Buffer.from(await req.arrayBuffer());
  // a part that arrived short must be sent again, never stored: it would leave a hole in the file
  const sent = Number(req.headers.get('content-length') || 0);
  if (sent && sent !== body.length) return Response.json({ error: 'part arrived incomplete, send it again' }, { status: 400 });
  if (!body.length || body.length > CHUNK + 1024) return Response.json({ error: 'bad chunk size' }, { status: 400 });
  try {
    await putPart(id, n, body);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: e instanceof UploadGone ? 410 : e instanceof UploadRefused ? 400 : 500 });
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const no = (await gate(req)) || (await forbidden(req, 'source', id));
  if (no) return no;
  if (!UUID.test(id)) return Response.json({ error: 'bad id' }, { status: 400 });
  const b = (await readJsonLimited(req, 256 * 1024)) as { action?: string; parts?: number; etags?: Record<string, string> };
  try {
    if (b.action === 'lag') {
      const r = await setPairLag(id, Number((b as { lag_s?: unknown }).lag_s));
      return Response.json(r, { status: r.ok ? 200 : 400 });
    }
    if (b.action === 'abort') {
      await abortUpload(id);
      return Response.json({ ok: true });
    }
    if (b.action === 'complete' && b.parts) return Response.json({ ok: true, ...(await completeUpload(id, b.parts, b.etags || {})) });
    return Response.json({ error: 'unknown action' }, { status: 400 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: e instanceof UploadGone ? 410 : e instanceof UploadRefused ? 400 : 500 });
  }
}
