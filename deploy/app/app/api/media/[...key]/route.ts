import { forbidden } from '@/lib/scope';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { localPath, storageMode } from '@/lib/storage';

// Local storage mode only: streams a file with HTTP Range support (iOS Safari needs 206s for video).
export const dynamic = 'force-dynamic';

const TYPES: Record<string, string> = { mp4: 'video/mp4', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', json: 'application/json' };

export async function GET(req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  if (storageMode() !== 'local') return new Response('not found', { status: 404 });
  const { key } = await ctx.params;
  // keys are pieces/<id>/… or sources/<id>/…: only the owner's brands (lib/scope.ts)
  const [top, owner] = key.map(decodeURIComponent);
  if (top !== 'pieces' && top !== 'sources') return new Response('not found', { status: 404 });
  const no = await forbidden(req, top === 'pieces' ? 'piece' : 'source', owner || '');
  if (no) return new Response('not found', { status: 404 });
  let file: string;
  try {
    file = localPath(key.map(decodeURIComponent).join('/'));
  } catch {
    return new Response('bad key', { status: 400 });
  }
  let size: number;
  try {
    size = (await stat(file)).size;
  } catch {
    return new Response('not found', { status: 404 });
  }
  const type = TYPES[file.split('.').pop()!.toLowerCase()] || 'application/octet-stream';
  const range = req.headers.get('range');
  const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600' };
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m && m[1] ? Number(m[1]) : NaN;
    let end = m && m[2] ? Number(m[2]) : size - 1;
    if (Number.isNaN(start)) {
      start = Math.max(0, size - end);
      end = size - 1;
    }
    end = Math.min(end, size - 1);
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    }
    const body = fileStream(file, start, end);
    return new Response(body, {
      status: 206,
      headers: { ...base, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
    });
  }
  const body = fileStream(file, 0, size - 1);
  return new Response(body, { status: 200, headers: { ...base, 'Content-Length': String(size) } });
}

/** File -> web stream that stops cleanly when the player cancels a range request (seeking, scrolling away). */
function fileStream(file: string, start: number, end: number): ReadableStream<Uint8Array> {
  const fs = createReadStream(file, { start, end, highWaterMark: 256 * 1024 });
  let closed = false;
  return new ReadableStream<Uint8Array>({
    start(c) {
      fs.on('data', (chunk) => {
        if (closed) return;
        try {
          c.enqueue(new Uint8Array(chunk as Buffer));
          if ((c.desiredSize ?? 1) <= 0) fs.pause();
        } catch {
          closed = true;
          fs.destroy();
        }
      });
      fs.on('end', () => { if (!closed) { closed = true; try { c.close(); } catch {} } });
      fs.on('error', (e) => { if (!closed) { closed = true; try { c.error(e); } catch {} } });
    },
    pull() { fs.resume(); },
    cancel() { closed = true; fs.destroy(); },
  });
}
