import { DEFAULT_BRAND } from '@/lib/brands';
import { brandParam } from '@/lib/brands';
import { recentUploads, startUpload } from '@/lib/uploads';

export const dynamic = 'force-dynamic';

// POST {filename, type, size, title, brand, duration_s} -> {id, chunk}. GET -> recent phone uploads.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { filename?: string; type?: string; size?: number; title?: string; brand?: string; duration_s?: number };
  if (!b.size || b.size < 1000) return Response.json({ error: 'empty file' }, { status: 400 });
  if (b.size > 20 * 1024 ** 3) return Response.json({ error: 'file over 20 GB' }, { status: 400 });
  if (b.type && !/^video\//.test(b.type)) return Response.json({ error: 'only video files' }, { status: 400 });
  const r = await startUpload({ filename: b.filename || 'recording.mp4', type: b.type || 'video/mp4', title: b.title || '', brand: brandParam(b.brand) || DEFAULT_BRAND, duration_s: b.duration_s });
  return Response.json(r);
}

export async function GET(req: Request) {
  return Response.json({ uploads: await recentUploads(brandParam(new URL(req.url).searchParams.get('brand'))) });
}
