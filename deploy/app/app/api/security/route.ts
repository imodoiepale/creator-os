import { securitySheet } from '@/lib/securitysheet';

// GET /api/security?days=7 -> the Security sheet (signed-in only, via middleware). Guide: deploy/SECURITY-DASHBOARD.md
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const days = Number(new URL(req.url).searchParams.get('days') || 7);
  try {
    return Response.json(await securitySheet(Number.isFinite(days) ? days : 7));
  } catch (e) {
    console.error('[security]', (e as Error).message);
    return Response.json({ error: 'security data unavailable' }, { status: 503 });
  }
}
