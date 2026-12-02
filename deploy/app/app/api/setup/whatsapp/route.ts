import { whatsappQr } from '@/lib/setup';

// GET /api/setup/whatsapp -> {state, qr}: the link QR from Evolution (internal network), shown on /setup so nobody
// needs an SSH tunnel to the Evolution manager. Signed-in only (middleware); QR codes expire in ~40 s.
export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(await whatsappQr(), { headers: { 'Cache-Control': 'no-store' } });
}
