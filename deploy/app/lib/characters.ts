import { randomUUID } from 'node:crypto';
import { q, tx } from '@/lib/db';
import { mediaUrl, putObject } from '@/lib/storage';
import type { Brand } from '@/lib/brands';

// P5: Studio -> Characters and "New UGC". The consent gate lives in Postgres (deploy/schema.sql jobs_consent_gate);
// gateWhy() repeats it here only to explain a refusal before the insert. Nothing here starts a GPU: lora_train and
// ugc_gen rows are picked up by the orchestrator (deploy/vps/orchestrator/characters.py).

export type Consent = { file_key?: string; rights?: 'owned' | 'licensed' | 'unclear'; by?: string; at?: string };
export type Subject = { kind: 'real' | 'fictional'; public_figure: boolean; consent: Consent };
export type Character = Subject & {
  id: string; brand: string; name: string; trigger: string; status: string; voice_id: string | null; created_at: string;
  refs: { id: string; url: string | null; caption: string | null }[];
  loras: { id: string; status: string; base: string; steps: number; quote_usd: number; cost_usd: number | null; error: string | null; created_at: string }[];
};

// Planning numbers (ngoma lora_train.py): ~1.2 s/step for a 9B FLUX-family LoRA at rank 16 on an A100 80GB, plus
// ~10 min of latent caching and pod start. RunPod A100 80GB on-demand ~ $1.64/h (LORA_GPU_USD_H overrides).
const SECS_PER_STEP = 1.2;
const OVERHEAD_S = 600;
export function quote(steps: number, usdPerHour = Number(globalThis.process?.env?.LORA_GPU_USD_H || 1.64)) {
  const minutes = Math.round((steps * SECS_PER_STEP + OVERHEAD_S) / 60);
  return { minutes, usd: Math.round((minutes / 60) * usdPerHour * 100) / 100, gpu: 'A100 80GB', usd_per_hour: usdPerHour };
}

/** null when this face may be used, else the reason (mirrors consent_ok() in schema.sql). */
export function gateWhy(s: Subject): string | null {
  const c = s.consent || {};
  if (s.public_figure !== false) return 'Public figures are never trained on or generated.';
  if (c.rights !== 'owned' && c.rights !== 'licensed') return 'The reference images must be owned or licensed.';
  if (s.kind === 'fictional') return null;
  if (!c.file_key || !c.by || !c.at) return 'A real person needs a signed release on file (who signed, when).';
  return null;
}

export class Refused extends Error {}
const refuse = (e: unknown): never => {
  const m = (e as Error).message || '';
  if (/consent gate|violates check|duplicate key/.test(m)) throw new Refused(m.replace(/^.*consent gate: /, ''));
  throw e;
};

export async function listCharacters(brand: Brand | null): Promise<Character[]> {
  const rows = await q<Omit<Character, 'refs' | 'loras'>>(
    `SELECT id, brand, name, trigger, kind, public_figure, consent, status, voice_id, created_at FROM characters
     WHERE status <> 'archived' AND ($1::text IS NULL OR brand = $1) ORDER BY created_at DESC LIMIT 100`, [brand]);
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const refs = await q<{ id: string; character_id: string; r2_key: string; caption: string | null }>(
    `SELECT id, character_id, r2_key, caption FROM character_assets WHERE kind='ref' AND character_id = ANY($1::uuid[]) ORDER BY created_at`, [ids]);
  const loras = await q<Character['loras'][number] & { character_id: string }>(
    `SELECT id, character_id, status, base, steps, quote_usd::float8 quote_usd, cost_usd::float8 cost_usd, error, created_at
     FROM loras WHERE character_id = ANY($1::uuid[]) ORDER BY created_at DESC`, [ids]);
  const urls = new Map(await Promise.all(refs.map(async (r) => [r.id, await mediaUrl(r.r2_key)] as const)));
  return rows.map((r) => ({
    ...r,
    consent: { ...r.consent, file_key: r.consent.file_key ? 'on file' : undefined }, // never hand out the release itself
    refs: refs.filter((x) => x.character_id === r.id).map((x) => ({ id: x.id, url: urls.get(x.id) ?? null, caption: x.caption })),
    loras: loras.filter((x) => x.character_id === r.id),
  }));
}

export async function createCharacter(b: { brand: Brand; name: string; trigger: string; kind: 'real' | 'fictional'; public_figure: boolean; rights: Consent['rights']; voice_id?: string | null }): Promise<string> {
  if (b.public_figure) throw new Refused('Public figures are never trained on or generated.');
  const r = await q<{ id: string }>(
    `INSERT INTO characters (brand, name, trigger, kind, public_figure, consent, voice_id) VALUES ($1,$2,$3,$4,false,$5,$6) RETURNING id`,
    [b.brand, b.name, b.trigger, b.kind, JSON.stringify({ rights: b.rights || 'unclear' }), b.voice_id || null]).catch(refuse);
  return r[0].id;
}

const IMG: [string, number[]][] = [['.jpg', [0xff, 0xd8, 0xff]], ['.png', [0x89, 0x50, 0x4e, 0x47]], ['.webp', [0x52, 0x49, 0x46, 0x46]]];
const PDF = [0x25, 0x50, 0x44, 0x46];
const starts = (b: Buffer, sig: number[]) => sig.every((x, i) => b[i] === x);
export const MAX_ASSET = 15 * 1024 * 1024;

/** A reference image. Kept in R2 under characters/<id>/refs/. */
export async function addRef(id: string, body: Buffer, caption: string | null): Promise<void> {
  const ext = IMG.find(([, sig]) => starts(body, sig))?.[0];
  if (!ext) throw new Refused('Reference images must be JPEG, PNG or WebP.');
  if (body.length > MAX_ASSET) throw new Refused('Image over 15 MB.');
  const key = `characters/${id}/refs/${randomUUID()}${ext}`;
  await putObject(key, body, ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg');
  await q(`INSERT INTO character_assets (character_id, kind, r2_key, caption) VALUES ($1,'ref',$2,$3)`, [id, key, caption?.slice(0, 500) || null]).catch(refuse);
}

/** The signed release (PDF or a photo of it) + who signed and when. Makes a real character usable. */
export async function setConsent(id: string, file: Buffer, by: string, at: string, rights: 'owned' | 'licensed'): Promise<void> {
  const ext = starts(file, PDF) ? '.pdf' : IMG.find(([, sig]) => starts(file, sig))?.[0];
  if (!ext) throw new Refused('The release must be a PDF or an image.');
  if (file.length > MAX_ASSET) throw new Refused('File over 15 MB.');
  if (!by.trim() || Number.isNaN(Date.parse(at))) throw new Refused('Say who signed and when.');
  const key = `characters/${id}/consent/${randomUUID()}${ext}`;
  await putObject(key, file, ext === '.pdf' ? 'application/pdf' : 'image/jpeg');
  await tx(async (run) => {
    await run(`INSERT INTO character_assets (character_id, kind, r2_key) VALUES ($1,'consent',$2)`, [id, key]);
    await run(`UPDATE characters SET consent = $2, status = CASE WHEN status='draft' THEN 'ready' ELSE status END, updated_at=now() WHERE id=$1`,
      [id, JSON.stringify({ file_key: key, rights, by: by.trim().slice(0, 120), at: new Date(at).toISOString() })]);
  }).catch(refuse);
}

/** Queue a training run. `approvedBy` + the quote the person saw are stored on the lora row; the pod starts on the next tick. */
export async function startTraining(id: string, b: { steps: number; rank: number; base: 'klein-9b' | 'krea-2'; approvedBy: string; quoteUsd: number }): Promise<string> {
  const c = (await q<Subject & { name: string }>(`SELECT name, kind, public_figure, consent FROM characters WHERE id=$1`, [id]))[0];
  if (!c) throw new Refused('No such character.');
  const why = gateWhy(c);
  if (why) throw new Refused(why);
  const n = (await q<{ n: number }>(`SELECT count(*)::int n FROM character_assets WHERE character_id=$1 AND kind='ref'`, [id]))[0].n;
  if (n < 4) throw new Refused(`${n} reference image(s); a character LoRA needs at least 4 (20 to 40 is the usual set).`);
  const fresh = quote(b.steps);
  if (Math.abs(fresh.usd - b.quoteUsd) > 0.01) throw new Refused(`The quote changed to $${fresh.usd.toFixed(2)}; approve again.`);
  if (!b.approvedBy.trim()) throw new Refused('Type your name to approve the spend.');
  return tx(async (run) => {
    const busy = await run(`SELECT 1 FROM loras WHERE character_id=$1 AND status IN ('queued','training')`, [id]);
    if (busy.length) throw new Refused('This character is already training.');
    const l = await run<{ id: string }>(`INSERT INTO loras (character_id, base, rank, steps, quote_usd, approved_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [id, b.base, b.rank, b.steps, fresh.usd, b.approvedBy.trim().slice(0, 80)]);
    await run(`INSERT INTO jobs (kind, payload) VALUES ('lora_train', $1)`, [JSON.stringify({ lora_id: l[0].id, character_id: id })]);
    await run(`UPDATE characters SET status='training', updated_at=now() WHERE id=$1`, [id]);
    return l[0].id;
  }).catch(refuse);
}

export type UgcRequest = {
  brand: Brand; mode: 'character' | 'one_image'; character_id?: string; engine: 'h3' | 'wan22' | 'headswap' | 'refmod' | 'lora';
  image_key?: string; subject?: Subject; product: string; angle: string; voice_id?: string | null; format: '9x16' | '16x9' | '4x5'; count: number;
};
const ENGINES = { one_image: ['h3', 'wan22', 'headswap'], character: ['refmod', 'lora'] } as const;

/** A one-image upload for "New UGC" (the face in it still needs its consent block in the request). */
export async function putUgcImage(body: Buffer): Promise<string> {
  const ext = IMG.find(([, sig]) => starts(body, sig))?.[0];
  if (!ext || body.length > MAX_ASSET) throw new Refused('Send a JPEG, PNG or WebP under 15 MB.');
  const key = `assets/ugc/${randomUUID()}${ext}`;
  await putObject(key, body, 'image/jpeg');
  return key;
}

/** The signed release for the person in a one-image request (PDF or a photo of it). */
export async function putUgcConsent(body: Buffer): Promise<string> {
  const ext = starts(body, PDF) ? '.pdf' : IMG.find(([, sig]) => starts(body, sig))?.[0];
  if (!ext || body.length > MAX_ASSET) throw new Refused('The release must be a PDF or an image under 15 MB.');
  const key = `assets/ugc/consent/${randomUUID()}${ext}`;
  await putObject(key, body, ext === '.pdf' ? 'application/pdf' : 'image/jpeg');
  return key;
}

/** One sources row (the batch) + `count` pieces, each with its own ugc_gen job. The database refuses without consent. */
export async function createUgc(r: UgcRequest): Promise<{ source_id: string; pieces: number }> {
  if (!(ENGINES[r.mode] as readonly string[] | undefined)?.includes(r.engine)) throw new Refused(`Engine ${r.engine} does not fit mode ${r.mode}.`);
  if (r.mode === 'one_image') {
    if (!r.image_key || !/^assets\/ugc\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(r.image_key)) throw new Refused('Upload the image first.');
    const why = gateWhy(r.subject || ({ kind: 'real', public_figure: true, consent: {} } as Subject));
    if (why) throw new Refused(why);
    if (r.subject?.kind === 'real' && !/^assets\/ugc\/consent\/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/.test(r.subject.consent.file_key || '')) throw new Refused('Upload the signed release first.');
  }
  const count = Math.max(1, Math.min(10, Math.floor(r.count || 1)));
  return tx(async (run) => {
    const sid = randomUUID();
    await run(`INSERT INTO sources (id, drive_file_id, title, kind, status, brand, track, stage_times) VALUES ($1,$2,$3,'ugc_gen','rendering',$4,'ugc', jsonb_build_object('rendering', now()))`,
      [sid, `ugc-gen-${sid}`, `UGC: ${r.product.slice(0, 80)}`, r.brand]);
    for (let i = 0; i < count; i++) {
      const pid = randomUUID();
      await run(`INSERT INTO pieces (id, source_id, format, recipe, status, brand, title, meta) VALUES ($1,$2,$3,'ugc-gen','planned',$4,$5,$6)`,
        [pid, sid, r.format, r.brand, `${r.product.slice(0, 60)} #${i + 1}`, JSON.stringify({ ai_generated: true, ugc_gen: { mode: r.mode, engine: r.engine, angle: r.angle } })]);
      const payload = {
        mode: r.mode, engine: r.engine, product: r.product.slice(0, 2000), angle: r.angle.slice(0, 500), voice_id: r.voice_id || null, n: i + 1,
        ...(r.mode === 'character' ? { character_id: r.character_id } : { image_key: r.image_key, subject: r.subject }),
      };
      await run(`INSERT INTO jobs (kind, source_id, piece_id, payload) VALUES ('ugc_gen',$1,$2,$3)`, [sid, pid, JSON.stringify(payload)]);
    }
    return { source_id: sid, pieces: count };
  }).catch(refuse);
}
