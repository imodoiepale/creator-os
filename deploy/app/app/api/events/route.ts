import { ownBrand, scope } from '@/lib/scope';
import { subscribe, type CreatorEvent } from '@/lib/events';
import { BRAND_IDS } from '@/lib/brands';

// GET /api/events[?brand=..] -> text/event-stream of CreatorEvent JSON (one per `data:` line). Postgres LISTEN/NOTIFY
// behind it (lib/events.ts), so the Factory screens move the moment the orchestrator changes a status.
// Auth by middleware. A comment line every 20 s keeps proxies from closing an idle stream.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const brands = scope(req, new URL(req.url).searchParams.get('brand'));
  const enc = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      const send = (s: string) => {
        try { c.enqueue(enc.encode(s)); } catch { stop(); }
      };
      send('retry: 3000\n\n');
      const off = subscribe((e: CreatorEvent) => {
        // job rows carry no brand; the client filters them by the piece/source it already knows
        // anything with a brand outside this user's brands never leaves the server; usage rows without a brand
        // (shared infrastructure) are dropped unless the user sees every brand
        if ('brand' in e && !(e.brand ? brands.includes(e.brand) : brands.length === BRAND_IDS.length)) return;
        send(`data: ${JSON.stringify(e)}\n\n`);
      });
      const ping = setInterval(() => send(': ping\n\n'), 20_000);
      stop = () => { clearInterval(ping); off(); };
      req.signal.addEventListener('abort', () => { stop(); try { c.close(); } catch { /* closed */ } });
    },
    cancel() { stop(); },
  });
  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' },
  });
}
