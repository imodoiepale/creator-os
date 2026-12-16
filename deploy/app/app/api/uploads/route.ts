import { ownBrand, scope } from '@/lib/scope';
import { MAX_BYTES, recentUploads, startUpload, UploadRefused } from '@/lib/uploads';
import { BodyTooLarge, readJsonLimited } from '@/lib/security';
import { songFrom } from '@/lib/songs';

export const dynamic = 'force-dynamic';

// POST {filename, type, size, title, brand, duration_s} -> {id, chunk}. A song adds kind:'song' + lib/songs.ts songFrom().
// GET -> recent phone uploads.
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await readJsonLimited(req, 64 * 1024); // pasted lyrics
  } catch (e) {
    if (e instanceof BodyTooLarge) return Response.json({ error: 'too much text' }, { status: 413 });
    throw e;
  }
  const b = body as { kind?: string; filename?: string; type?: string; size?: number; title?: string; brand?: string; duration_s?: number; track?: string };
  if (!b.size || b.size < 1000) return Response.json({ error: 'empty file' }, { status: 400 });
  if (typeof b.size !== 'number' || b.size > MAX_BYTES) return Response.json({ error: 'file over 20 GB' }, { status: 400 });
  const song = b.kind === 'song' ? songFrom(body as Record<string, unknown>) : null;
  if (typeof song === 'string') return Response.json({ error: song }, { status: 400 });
  if (!song && b.type && !/^video\//.test(b.type)) return Response.json({ error: 'only video files' }, { status: 400 });
  const brand = ownBrand(req, b.brand || scope(req)[0]);
  if (!brand) return Response.json({ error: 'not your brand' }, { status: 403 });
  try {
    const r = await startUpload({ filename: String(b.filename || 'recording.mp4').slice(0, 255), type: String(b.type || 'video/mp4').slice(0, 100), size: b.size, title: song ? `${song.title} - ${song.artist}`.slice(0, 200) : String(b.title || '').slice(0, 200), brand, duration_s: typeof b.duration_s === 'number' ? b.duration_s : null, track: b.track === 'camera' || b.track === 'screen' ? b.track : null, song });
    return Response.json(r);
  } catch (e) {
    if (e instanceof UploadRefused) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

export async function GET(req: Request) {
  return Response.json({ uploads: await recentUploads(scope(req, new URL(req.url).searchParams.get('brand'))) });
}
