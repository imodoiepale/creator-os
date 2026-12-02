import { Client } from 'pg';

// One LISTEN creator_events connection per server process, fanned out to every open /api/events stream.
// The NOTIFYs come from the schema.sql triggers on sources / pieces / jobs (status changes) and usage_events.
// It reconnects with backoff; subscribers get a {"t":"reconnect"} so they can refetch the snapshot.

export type CreatorEvent =
  | { t: 'source' | 'piece'; id: string; status: string; brand: string }
  | { t: 'job'; id: string; kind: string; status: string; piece_id: string | null; source_id: string | null }
  | { t: 'usage'; provider: string; kind: string; brand: string | null; model: string | null; tokens: number; gpu_s: number; usd: number }
  | { t: 'reconnect' };

type Sub = (e: CreatorEvent) => void;
const g = globalThis as unknown as { __creatorBus?: { subs: Set<Sub>; client: Client | null; connecting: boolean; wait: number } };
const bus = (g.__creatorBus ??= { subs: new Set(), client: null, connecting: false, wait: 1000 });

function emit(e: CreatorEvent) {
  for (const s of bus.subs) {
    try { s(e); } catch { /* a closed stream drops itself */ }
  }
}

async function connect(): Promise<void> {
  if (bus.client || bus.connecting || !bus.subs.size) return;
  bus.connecting = true;
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  const retry = () => {
    if (bus.client === c) bus.client = null;
    c.end().catch(() => {});
    setTimeout(() => void connect(), bus.wait);
    bus.wait = Math.min(bus.wait * 2, 30_000);
  };
  c.on('error', (e) => { console.error('[events] listener error', e.message); retry(); });
  c.on('notification', (m) => {
    if (m.channel !== 'creator_events' || !m.payload) return;
    try { emit(JSON.parse(m.payload) as CreatorEvent); } catch { /* not ours */ }
  });
  try {
    await c.connect();
    await c.query('LISTEN creator_events');
    bus.client = c;
    if (bus.wait > 1000) emit({ t: 'reconnect' }); // missed events while down: refetch
    bus.wait = 1000;
  } catch (e) {
    console.error('[events] connect failed', (e as Error).message);
    retry();
  } finally {
    bus.connecting = false;
  }
}

/** Subscribe to live events; returns the unsubscribe. The LISTEN connection closes when nobody listens. */
export function subscribe(fn: Sub): () => void {
  bus.subs.add(fn);
  void connect();
  return () => {
    bus.subs.delete(fn);
    if (!bus.subs.size && bus.client) {
      const c = bus.client;
      bus.client = null;
      void c.end().catch(() => {});
    }
  };
}
