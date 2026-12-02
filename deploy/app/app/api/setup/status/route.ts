import { setupStatus } from '@/lib/setup';

// GET /api/setup/status -> the /setup checklist: per integration ok/missing key NAMES/live detail + guide.
// Signed-in only (middleware). Never returns a key value.
export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(await setupStatus(), { headers: { 'Cache-Control': 'no-store' } });
}
