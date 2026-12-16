import { gate } from '@/lib/gate';
import { addRef, MAX_ASSET, quote, Refused, setConsent, startTraining } from '@/lib/characters';
import { readJsonLimited } from '@/lib/security';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// GET ?steps=N -> the quote. POST multipart {action: ref, file, caption?} | {action: consent, file, by, at, rights}
// POST JSON {action: train, steps, rank, base, approved_by, quote_usd} -> {lora_id}: starts a paid GPU pod on the next tick.
export async function GET(req: Request) {
  const shut = await gate(req);
  if (shut) return shut;
  const steps = Math.max(100, Math.min(20000, Number(new URL(req.url).searchParams.get('steps')) || 3000));
  return Response.json({ quote: quote(steps) });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const shut = await gate(req);
  if (shut) return shut;
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ error: 'bad id' }, { status: 400 });
  try {
    if ((req.headers.get('content-type') || '').startsWith('multipart/form-data')) {
      if (Number(req.headers.get('content-length') || 0) > MAX_ASSET + 64 * 1024) return Response.json({ error: 'file over 15 MB' }, { status: 413 });
      const f = await req.formData();
      const file = f.get('file');
      if (!(file instanceof File)) return Response.json({ error: 'no file' }, { status: 400 });
      const body = Buffer.from(await file.arrayBuffer());
      if (f.get('action') === 'consent') {
        const rights = f.get('rights') === 'licensed' ? 'licensed' : 'owned';
        await setConsent(id, body, String(f.get('by') || ''), String(f.get('at') || ''), rights);
      } else {
        await addRef(id, body, String(f.get('caption') || '') || null);
      }
      return Response.json({ ok: true });
    }
    const b = await readJsonLimited<Record<string, unknown>>(req, 4 * 1024);
    if (b.action !== 'train') return Response.json({ error: 'unknown action' }, { status: 400 });
    const rank = [4, 8, 16, 32, 64, 128].includes(Number(b.rank)) ? Number(b.rank) : 16;
    const lora_id = await startTraining(id, {
      steps: Math.max(100, Math.min(20000, Math.floor(Number(b.steps) || 3000))), rank,
      base: b.base === 'krea-2' ? 'krea-2' : 'klein-9b', approvedBy: String(b.approved_by || ''), quoteUsd: Number(b.quote_usd),
    });
    return Response.json({ lora_id });
  } catch (e) {
    if (e instanceof Refused) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
