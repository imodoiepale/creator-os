import type { Scope } from './scope';
import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, open as fsOpen, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createReadStream } from 'node:fs';
import { q } from './db';
import { localPath, storageMode } from './storage';
import { looksLikeVideo } from './security';
import { looksLikeAudio, SONG_EXT, SONG_MAX_BYTES, type Song } from './songs';
import { BRANDS, type Brand } from './brands';

// Record / upload from the phone straight into the autopilot.
// CONTRACTS "Brands and intake": one intake path. The app gets the file into R2 at
// sources/<id>/original.<ext>, then inserts the sources row with status 'uploaded', r2_key and brand,
// and nothing else: lane C's orchestrator turns every 'uploaded' source into its transcribe job.
// 1. start    -> a new source id (no row yet) + R2 multipart upload
// 2. part n   -> 8 MB chunks, each retried by the client; R2 UploadPart (local: part files)
// 3. complete -> object in R2, then INSERT sources (..., status 'uploaded', drive_file_id 'app-upload-<uuid>')

export const CHUNK = 8 * 1024 * 1024;
export const MAX_BYTES = 20 * 1024 ** 3;
// Limits (deploy/SECURITY.md F8): an upload may only fill the size it declared at start (+1 part of
// slack), at most MAX_OPEN uploads are open at once and an open upload expires after a day; the finished
// object must start like a video container (ftyp / EBML), else it is deleted before any worker parses it.
const MAX_OPEN = 12;
const TTL_MS = 24 * 3600_000;
const EXT = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.insv']);

export type Track = 'camera' | 'screen';
type Up = { key: string; ext: string; size: number; maxParts: number; uploadId?: string; etags: Map<number, string>; created: number; title: string; brand: Brand; duration_s: number | null; track: Track | null; song: Song | null };
const g = globalThis as unknown as { __danUploads?: Map<string, Up> };
const ups = () => (g.__danUploads ||= new Map());

async function s3() {
  const mod = await import('@aws-sdk/client-s3');
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  const client = new mod.S3Client({
    region: 'auto',
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID!, secretAccessKey: R2_SECRET_ACCESS_KEY! },
  });
  return { client, mod, bucket: process.env.R2_BUCKET || 'dan-content' };
}

export function extOf(filename: string, type: string, song = false): string {
  const e = path.extname(filename || '').toLowerCase();
  if (song) return SONG_EXT.includes(e) ? e : '.mp3'; // only a name: ffmpeg reads the content
  if (EXT.has(e)) return e;
  if (/quicktime/.test(type)) return '.mov';
  if (/webm/.test(type)) return '.webm';
  return '.mp4';
}

export class UploadRefused extends Error {}

/** The file must be what it was sent as: audio for a song, a video container for everything else. */
const wrongFile = (up: Up, head: Uint8Array): string | null =>
  up.song ? (looksLikeAudio(head) ? null : 'not an audio file (mp3, wav, m4a, flac or ogg)')
    : looksLikeVideo(head) ? null : 'not a video file (mp4, mov, m4v, insv, mkv or webm)';

/** brand of an upload still in progress (no sources row yet), for the brand-scope guard */
export const uploadBrand = (id: string): Brand | null => ups().get(id)?.brand ?? null;

function openUpload(id: string): Up {
  const up = ups().get(id);
  if (!up || Date.now() - up.created > TTL_MS) {
    if (up) void abortUpload(id);
    throw new UploadGone('upload not found (server restarted?): start again');
  }
  return up;
}

export async function startUpload(b: { filename: string; type: string; size: number; title: string; brand: Brand; duration_s?: number | null; track?: Track | null; song?: Song | null }): Promise<{ id: string; chunk: number; direct: boolean }> {
  if (!Number.isFinite(b.size) || b.size < 1000 || b.size > MAX_BYTES) throw new UploadRefused('bad file size');
  if (b.song && b.size > SONG_MAX_BYTES) throw new UploadRefused('song over 300 MB');
  for (const [id, u] of ups()) if (Date.now() - u.created > TTL_MS) await abortUpload(id);
  if (ups().size >= MAX_OPEN) throw new UploadRefused('too many uploads in progress: finish or cancel one first');
  const ext = extOf(b.filename, b.type, !!b.song);
  const title = (b.title || b.filename || 'Recorded on the phone').slice(0, 200);
  const row = { id: randomUUID() };
  const key = `sources/${row.id}/original${ext}`;
  const duration = b.duration_s && Number.isFinite(b.duration_s) ? b.duration_s : null;
  const up: Up = { key, ext, size: b.size, maxParts: Math.ceil(b.size / CHUNK) + 1, etags: new Map(), created: Date.now(), title, brand: b.brand, duration_s: duration, track: b.track && BRANDS[b.brand]?.tracks?.includes(b.track) ? b.track : null, song: b.song || null };
  if (storageMode() === 'r2') {
    const { client, mod, bucket } = await s3();
    const r = await client.send(new mod.CreateMultipartUploadCommand({ Bucket: bucket, Key: key, ContentType: b.type || 'video/mp4' }));
    up.uploadId = r.UploadId;
  } else {
    await mkdir(localPath(`uploads/${row.id}`), { recursive: true });
  }
  ups().set(row.id, up);
  return { id: row.id, chunk: CHUNK, direct: storageMode() === 'r2' };
}

export class UploadGone extends Error {}

export async function putPart(id: string, n: number, body: Buffer): Promise<void> {
  const up = openUpload(id);
  if (n < 1 || n > up.maxParts) throw new UploadRefused('bad part number');
  const wrong = n === 1 ? wrongFile(up, body.subarray(0, 16)) : null;
  if (wrong) throw new UploadRefused(wrong);
  if (storageMode() === 'r2') {
    const { client, mod, bucket } = await s3();
    const r = await client.send(new mod.UploadPartCommand({ Bucket: bucket, Key: up.key, UploadId: up.uploadId, PartNumber: n, Body: body }));
    up.etags.set(n, r.ETag!);
  } else {
    await writeFile(localPath(`uploads/${id}/${String(n).padStart(5, '0')}`), body);
    up.etags.set(n, 'local');
  }
}

/** Presigned UploadPart URLs (1 h) so the phone PUTs each 8 MB part straight to R2 (CONTRACTS: presigned multipart). */
export async function signParts(id: string, from: number, to: number): Promise<{ n: number; url: string }[]> {
  const up = openUpload(id);
  if (!Number.isInteger(from) || !Number.isInteger(to)) throw new UploadRefused('bad part range');
  if (storageMode() !== 'r2' || !up.uploadId) return [];
  const { client, mod, bucket } = await s3();
  const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');
  const out: { n: number; url: string }[] = [];
  for (let n = Math.max(1, from); n <= Math.min(to, from + 49, up.maxParts); n++) {
    out.push({ n, url: await getSignedUrl(client, new mod.UploadPartCommand({ Bucket: bucket, Key: up.key, UploadId: up.uploadId, PartNumber: n }), { expiresIn: 900 }) });
  }
  return out;
}

export async function completeUpload(id: string, parts: number, etags: Record<string, string> = {}): Promise<{ key: string }> {
  const up = openUpload(id);
  if (!Number.isInteger(parts) || parts < 1 || parts > up.maxParts) throw new UploadRefused('bad part count');
  for (const [n, tag] of Object.entries(etags)) if (/^\d+$/.test(n) && typeof tag === 'string' && tag) up.etags.set(Number(n), tag);
  for (let n = 1; n <= parts; n++) if (!up.etags.has(n)) throw new UploadRefused(`part ${n} missing`);
  if (storageMode() === 'r2') {
    const { client, mod, bucket } = await s3();
    // presigned part URLs cannot cap a part's size, so check what actually arrived before completing
    let total = 0;
    let marker: string | undefined;
    do {
      const lp = await client.send(new mod.ListPartsCommand({ Bucket: bucket, Key: up.key, UploadId: up.uploadId, PartNumberMarker: marker }));
      for (const pt of lp.Parts || []) total += pt.Size || 0;
      marker = lp.IsTruncated ? lp.NextPartNumberMarker : undefined;
    } while (marker);
    if (total > up.size + CHUNK) {
      await abortUpload(id);
      throw new UploadRefused(`uploaded ${total} bytes, more than the ${up.size} declared`);
    }
    await client.send(new mod.CompleteMultipartUploadCommand({
      Bucket: bucket, Key: up.key, UploadId: up.uploadId,
      MultipartUpload: { Parts: Array.from({ length: parts }, (_, i) => ({ PartNumber: i + 1, ETag: up.etags.get(i + 1)! })) },
    }));
    const head = await client.send(new mod.GetObjectCommand({ Bucket: bucket, Key: up.key, Range: 'bytes=0-15' }));
    const wrong = wrongFile(up, await head.Body!.transformToByteArray());
    if (wrong) {
      await client.send(new mod.DeleteObjectCommand({ Bucket: bucket, Key: up.key })).catch(() => {});
      ups().delete(id);
      throw new UploadRefused(wrong);
    }
  } else {
    const dir = localPath(`uploads/${id}`);
    const files = (await readdir(dir)).sort();
    let total = 0;
    for (const f of files) total += (await stat(path.join(dir, f))).size;
    if (total > up.size + CHUNK) {
      await abortUpload(id);
      throw new UploadRefused(`uploaded ${total} bytes, more than the ${up.size} declared`);
    }
    const fh = await fsOpen(path.join(dir, files[0]), 'r');
    const head = Buffer.alloc(16);
    await fh.read(head, 0, 16, 0);
    await fh.close();
    const wrong = wrongFile(up, head);
    if (wrong) {
      await abortUpload(id);
      throw new UploadRefused(wrong);
    }
    const out = localPath(up.key);
    await mkdir(path.dirname(out), { recursive: true });
    const ws = createWriteStream(out);
    for (const f of files) await pipeline(createReadStream(path.join(dir, f)), ws, { end: false });
    ws.end();
    await new Promise<void>((ok) => ws.on('finish', () => ok()));
    await rm(dir, { recursive: true, force: true });
  }
  ups().delete(id);
  if (up.song) {
    await q(
      `INSERT INTO sources (id, drive_file_id, title, duration_s, status, r2_key, brand, kind, song) VALUES ($1,$2,$3,$4,'uploaded',$5,$6,'song',$7)`,
      [id, `app-upload-${randomUUID()}`, up.title, up.duration_s, up.key, up.brand, JSON.stringify(up.song)],
    );
    return { key: up.key };
  }
  await q(
    up.track
      ? `INSERT INTO sources (id, drive_file_id, title, duration_s, status, r2_key, brand, track) VALUES ($1,$2,$3,$4,'uploaded',$5,$6,$7)`
      : `INSERT INTO sources (id, drive_file_id, title, duration_s, status, r2_key, brand) VALUES ($1,$2,$3,$4,'uploaded',$5,$6)`,
    up.track ? [id, `app-upload-${randomUUID()}`, up.title, up.duration_s, up.key, up.brand, up.track] : [id, `app-upload-${randomUUID()}`, up.title, up.duration_s, up.key, up.brand],
  );
  return { key: up.key };
}

export async function abortUpload(id: string): Promise<void> {
  const up = ups().get(id);
  ups().delete(id);
  if (up?.uploadId && storageMode() === 'r2') {
    const { client, mod, bucket } = await s3();
    await client.send(new mod.AbortMultipartUploadCommand({ Bucket: bucket, Key: up.key, UploadId: up.uploadId })).catch(() => {});
  }
  if (storageMode() === 'local') await rm(localPath(`uploads/${id}`), { recursive: true, force: true }).catch(() => {});
}

/** Recent phone uploads with where they are in the pipeline. */
export async function recentUploads(brand: Scope) {
  return q<{ id: string; title: string; brand: string; status: string; error: string | null; created_at: string; pieces: number; ready: number; duration_s: number | null; track: string | null; pair: Record<string, unknown> | null }>(
    `SELECT s.id, s.title, s.brand, s.status, s.error, s.created_at, s.duration_s::float8 AS duration_s,
            to_jsonb(s)->>'track' AS track, to_jsonb(s)->'pair' AS pair,
            count(p.id)::int AS pieces, count(p.id) FILTER (WHERE p.status = 'ready')::int AS ready
     FROM sources s LEFT JOIN pieces p ON p.source_id = s.id
     WHERE s.drive_file_id LIKE 'app-upload-%' AND (s.brand = ANY($1::text[]))
     GROUP BY s.id ORDER BY s.created_at DESC LIMIT 30`,
    [brand],
  );
}

/**
 * James nudges the camera/screen lag: lane C reads sources.pair.lag_s on both rows before planning starts.
 * Only while both rows are still 'uploaded'/'pairing'; afterwards the change needs a fix note.
 */
export async function setPairLag(id: string, lag: number): Promise<{ ok: boolean; error?: string }> {
  if (!Number.isFinite(lag) || Math.abs(lag) > 600) return { ok: false, error: 'lag must be within ±600 s' };
  const rows = await q<{ id: string; status: string }>(
    `SELECT id, status FROM sources WHERE track IS NOT NULL AND (id = $1 OR id = (SELECT pair_id FROM sources WHERE id = $1) OR pair_id = $1)`,
    [id],
  );
  if (!rows.length) return { ok: false, error: 'not a paired camera/screen recording' };
  if (rows.some((r) => !['uploaded', 'pairing'].includes(r.status))) return { ok: false, error: 'planning already started: send a fix note instead' };
  await q(
    `UPDATE sources SET pair = jsonb_set(coalesce(pair,'{}'::jsonb), '{lag_s}', to_jsonb($2::float8))
          || jsonb_build_object('lag_set_by', 'app'), updated_at = now() WHERE id = ANY($1::uuid[])`,
    [rows.map((r) => r.id), Math.round(lag * 100) / 100],
  );
  return { ok: true };
}
