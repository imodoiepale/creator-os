import { api } from './api';

const CHUNK_RETRIES = 4;
const PARALLEL = 6; // 8 MB parts in flight per file

/** Chunked upload of one file -> its sources row (lib/uploads.ts). `body` = the extra fields of POST /api/uploads. */
export async function uploadFile(f: File, body: Record<string, unknown>, onBytes: (n: number) => void, aborted: () => boolean): Promise<void> {
  const start = await api.send<{ id: string; chunk: number; direct: boolean }>('/api/uploads', 'POST', { filename: f.name, type: f.type || 'video/mp4', size: f.size, ...body });
  const parts = Math.ceil(f.size / start.chunk);
  const etags: Record<string, string> = {};
  const urls = new Map<number, string>();
  let direct = start.direct;
  let signing: Promise<void> | null = null;
  // presigned part URLs, 50 at a time, shared by the parallel senders
  const urlFor = async (n: number): Promise<string | null> => {
    for (let tries = 0; !urls.has(n) && tries < 3; tries++) {
      signing ??= api.get<{ urls: { n: number; url: string }[] }>(`/api/uploads/${start.id}?from=${n}&to=${n + 49}`)
        .then((r) => { r.urls.forEach((x) => urls.set(x.n, x.url)); }).finally(() => { signing = null; });
      await signing;
    }
    return urls.get(n) || null;
  };
  const putPart = async (n: number) => {
    const blob = f.slice((n - 1) * start.chunk, Math.min(f.size, n * start.chunk));
    // 1) straight to R2 with a presigned part URL (needs the bucket's CORS rule: PUT + expose ETag)
    const url = direct ? await urlFor(n) : null;
    if (url) {
      for (let a = 0; a < 3; a++) {
        const res = await fetch(url, { method: 'PUT', body: blob }).catch(() => null);
        const tag = res?.ok ? res.headers.get('ETag') : null;
        if (tag) { etags[n] = tag; onBytes(blob.size); return; }
        if (res?.ok) break; // uploaded but ETag hidden by CORS: switch to the app path
        await new Promise((w) => setTimeout(w, 800 * (a + 1)));
      }
      direct = false; // fall back to uploading through the app for the rest
    }
    // 2) through the app (local mode, or R2 CORS not set up yet)
    for (let a = 0; ; a++) {
      const res = await fetch(`/api/uploads/${start.id}?n=${n}`, { method: 'PUT', body: blob, headers: { 'Content-Type': 'application/octet-stream' } }).catch(() => null);
      if (res?.ok) break;
      if (res?.status === 410) throw new Error('The server restarted during the upload. Tap Send again.');
      if (a >= CHUNK_RETRIES) throw new Error('Upload keeps failing: check the connection and try again.');
      await new Promise((ok) => setTimeout(ok, 800 * (a + 1)));
    }
    onBytes(blob.size);
  };
  // PARALLEL parts in flight at once: one-at-a-time waited a full round trip per 8 MB part
  let next = 1;
  const sender = async () => {
    while (next <= parts) {
      if (aborted()) throw new Error('cancelled');
      await putPart(next++);
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(PARALLEL, parts) }, sender));
    if (aborted()) throw new Error('cancelled');
  } catch (e) {
    void api.send(`/api/uploads/${start.id}`, 'POST', { action: 'abort' }).catch(() => {}); // frees the half-sent file
    throw e;
  }
  await api.send(`/api/uploads/${start.id}`, 'POST', { action: 'complete', parts, etags });
}
