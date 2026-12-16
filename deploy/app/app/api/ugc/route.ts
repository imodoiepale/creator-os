import { brandParam, DEFAULT_BRAND } from '@/lib/brands';
import { createUgc, MAX_ASSET, putUgcConsent, putUgcImage, Refused, type Subject, type UgcRequest } from '@/lib/characters';
import { gate } from '@/lib/gate';
import { readJsonLimited } from '@/lib/security';

export const dynamic = 'force-dynamic';

// POST multipart {file} -> {image_key} (the one image); {action: consent, file} -> {file_key} (its signed release). POST JSON UgcRequest -> {source_id, pieces}.
// The database refuses a one-image request whose subject has no consent record (schema.sql jobs_consent_gate).
export async function POST(req: Request) {
  const no = await gate(req);
  if (no) return no;
  try {
    if ((req.headers.get('content-type') || '').startsWith('multipart/form-data')) {
      if (Number(req.headers.get('content-length') || 0) > MAX_ASSET + 64 * 1024) return Response.json({ error: 'file over 15 MB' }, { status: 413 });
      const f = await req.formData();
      const file = f.get('file');
      if (!(file instanceof File)) return Response.json({ error: 'no file' }, { status: 400 });
      const body = Buffer.from(await file.arrayBuffer());
      return Response.json(f.get('action') === 'consent' ? { file_key: await putUgcConsent(body) } : { image_key: await putUgcImage(body) });
    }
    const b = await readJsonLimited<Record<string, unknown>>(req, 16 * 1024);
    const s = (b.subject || {}) as Record<string, unknown>;
    const c = (s.consent || {}) as Record<string, unknown>;
    const subject: Subject = {
      kind: s.kind === 'fictional' ? 'fictional' : 'real',
      public_figure: s.public_figure !== false,
      consent: {
        rights: c.rights === 'owned' || c.rights === 'licensed' ? c.rights : 'unclear',
        file_key: typeof c.file_key === 'string' ? c.file_key.slice(0, 300) : undefined,
        by: typeof c.by === 'string' ? c.by.slice(0, 120) : undefined,
        at: typeof c.at === 'string' && !Number.isNaN(Date.parse(c.at)) ? new Date(c.at).toISOString() : undefined,
      },
    };
    const r: UgcRequest = {
      brand: brandParam(String(b.brand || '')) || DEFAULT_BRAND,
      mode: b.mode === 'character' ? 'character' : 'one_image',
      character_id: typeof b.character_id === 'string' ? b.character_id : undefined,
      engine: String(b.engine || '') as UgcRequest['engine'],
      image_key: typeof b.image_key === 'string' ? b.image_key : undefined,
      subject,
      product: String(b.product || '').trim(),
      angle: String(b.angle || '').trim(),
      voice_id: typeof b.voice_id === 'string' && b.voice_id ? b.voice_id.slice(0, 80) : null,
      format: b.format === '16x9' || b.format === '4x5' ? b.format : '9x16',
      count: Number(b.count) || 1,
    };
    if (!r.product) return Response.json({ error: 'Say what the product or offer is.' }, { status: 400 });
    return Response.json(await createUgc(r));
  } catch (e) {
    if (e instanceof Refused) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
