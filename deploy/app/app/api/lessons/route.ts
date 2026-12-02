import { ownBrand, scope } from '@/lib/scope';
import { q } from '@/lib/db';
import { BRANDS, brandName, isBrand } from '@/lib/brands';
import { notify } from '@/lib/notify';
import { clientIp, rateLimit, readJsonLimited } from '@/lib/security';

// Lessons loop (library/lessons/README.md): the Rules tab lists proposals per brand and proposes / approves /
// rejects them. The orchestrator writes + commits approved ones (status committed + commit_sha + lesson_file).
// Auth and same-origin (CSRF) checks are the middleware's, like every other route.
export const dynamic = 'force-dynamic';

export interface LessonProposal {
  id: number; brand: string; text: string; source: string; status: string; created_at: string;
  decided_at: string | null; decided_by: string | null; commit_sha: string | null; lesson_file: string | null; error: string | null;
}

export async function GET(req: Request) {
  const brand = scope(req, new URL(req.url).searchParams.get('brand'));
  const lessons = await q<LessonProposal>(
    `SELECT * FROM lesson_proposals WHERE (brand = ANY($1::text[])) ORDER BY (status = 'proposed') DESC, id DESC LIMIT 200`, [brand]);
  return Response.json({ lessons });
}

export async function POST(req: Request) {
  if (!(await rateLimit('lessons:' + clientIp(req), 30, 60_000))) return Response.json({ error: 'slow down' }, { status: 429 });
  const b = await readJsonLimited<{ action?: string; brand?: string; text?: string; id?: number }>(req, 8 * 1024);
  if (b.action === 'propose') {
    const text = String(b.text || '').split(/\s+/).join(' ').trim().slice(0, 1000);
    if (!isBrand(b.brand)) return Response.json({ error: 'pick a brand' }, { status: 400 });
    if (!ownBrand(req, b.brand)) return Response.json({ error: 'not your brand' }, { status: 403 });
    if (!text) return Response.json({ error: 'write the rule' }, { status: 400 });
    const [row] = await q<LessonProposal>(`INSERT INTO lesson_proposals (brand, text, source) VALUES ($1,$2,'app') RETURNING *`, [b.brand, text]);
    void notify(`Lesson #${row.id} proposed for ${BRANDS[b.brand].name} (app): ${text}. Reply approve ${row.id} or reject ${row.id}.`, { brand: b.brand });
    return Response.json({ lesson: row });
  }
  if (b.action === 'approve' || b.action === 'reject') {
    const id = Number(b.id);
    if (!Number.isInteger(id) || id <= 0) return Response.json({ error: 'bad id' }, { status: 400 });
    const status = b.action === 'approve' ? 'approved' : 'rejected';
    const [row] = await q<LessonProposal>(
      `UPDATE lesson_proposals SET status = $1, decided_by = 'app', decided_at = now() WHERE id = $2 AND status = 'proposed' AND brand = ANY($3::text[]) RETURNING *`, [status, id, scope(req)]);
    if (!row) return Response.json({ error: `lesson #${id} is not waiting for a decision` }, { status: 409 });
    void notify(`Lesson #${id} ${status} in the app for ${brandName(row.brand)}: ${row.text.slice(0, 200)}`, { brand: row.brand });
    return Response.json({ lesson: row });
  }
  return Response.json({ error: 'action must be propose|approve|reject' }, { status: 400 });
}
