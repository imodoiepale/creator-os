import { forbidden } from '@/lib/scope';
import { q } from '@/lib/db';
import { getObject } from '@/lib/storage';

// GET /api/world/thumb/<piece id> -> that piece's thumbnail bytes, same-origin, so the 3D video wall can load it as a
// WebGL texture (presigned R2 URLs would need a GET CORS rule on the bucket). Auth by middleware; uuid-checked.
export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const no = await forbidden(req, 'piece', id);
  if (no) return no;
  if (!UUID.test(id)) return new Response('bad id', { status: 400 });
  const [p] = await q<{ thumb_key: string | null }>('SELECT thumb_key FROM pieces WHERE id = $1', [id]);
  if (!p?.thumb_key) return new Response('not found', { status: 404 });
  try {
    const body = await getObject(p.thumb_key);
    const type = /\.png$/i.test(p.thumb_key) ? 'image/png' : 'image/jpeg';
    return new Response(new Uint8Array(body), { headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=3600' } });
  } catch {
    return new Response('not found', { status: 404 });
  }
}
