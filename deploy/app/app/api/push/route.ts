import { requestUser } from '@/lib/scope';
import { hasSubscription, pushAll, pushConfigured, pushTable, subscribe, unsubscribe } from '@/lib/push';

// Web push for this device.
//   GET  ?endpoint=  -> {configured, table, publicKey, subscribed}
//   POST {subscription, brand}     -> subscribe   | POST {test: true} -> send a test push to every device
//   DELETE {endpoint}              -> unsubscribe
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const endpoint = new URL(req.url).searchParams.get('endpoint') || '';
  const table = await pushTable();
  return Response.json({
    configured: pushConfigured(), table, publicKey: process.env.VAPID_PUBLIC_KEY || null,
    subscribed: table && endpoint ? await hasSubscription(endpoint) : false,
  });
}

export async function POST(req: Request) {
  if (!pushConfigured()) return Response.json({ error: 'Push is not set up on the server (VAPID keys)' }, { status: 503 });
  if (!(await pushTable())) return Response.json({ error: 'Push table missing: run deploy/schema.sql' }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as { subscription?: Parameters<typeof subscribe>[0]; brand?: string; test?: boolean };
  if (b.test) {
    const n = await pushAll({ title: 'Notifications are on', body: 'You will get a push when pieces are ready to review.', url: '/home?tab=queue', tag: 'test' }, null, requestUser(req));
    return Response.json({ ok: n > 0, delivered: n });
  }
  try {
    const user = requestUser(req);
    if (!user) return Response.json({ error: 'not signed in' }, { status: 401 });
    await subscribe(b.subscription || {}, String(b.brand || 'all'), req.headers.get('user-agent') || '', user);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { endpoint?: string };
  if (b.endpoint && (await pushTable())) await unsubscribe(String(b.endpoint));
  return Response.json({ ok: true });
}
