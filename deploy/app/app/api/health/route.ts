import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await q('SELECT 1');
    return Response.json({ ok: true });
  } catch (e) {
    // public route: log the reason, never show it (it can name hosts, users and roles)
    console.error('[health]', (e as Error).message);
    return Response.json({ ok: false }, { status: 503 });
  }
}
