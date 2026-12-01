import { subscribe, type CreatorEvent } from '@/lib/events';
import { brandParam } from '@/lib/brands';

// GET /api/events[?brand=..] -> text/event-stream of CreatorEvent JSON (one per `data:` line). Postgres LISTEN/NOTIFY
// behind it (lib/events.ts), so the Factory screens move the moment the orchestrator changes a status.
// Auth by middleware. A comment line every 20 s keeps proxies from closing an idle stream.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const brand = brandParam(new URL(req.url).searchParams.get('brand'));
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
        if (brand && 'brand' in e && e.brand && e.brand !== brand) return;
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
