import webpush from 'web-push';
import { q } from './db';
import { SOLO_USER } from './auth';
import { userBrands } from './scope';
import { notify } from './notify';
import { isBrand, type Brand } from './brands';

// Web push to the installed PWA (VAPID). Subscriptions live in push_subscriptions (one row per device).
// Env: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto: or https:), generated once with
//   npx web-push generate-vapid-keys
// NOTIFY_READY: push (default; lane C already sends "N more ready" to Telegram/WhatsApp) | both (WhatsApp when no device
// took the push) | whatsapp | all | off.

export interface PushPayload { title: string; body: string; url?: string; tag?: string }
type SubRow = { endpoint: string; keys: { p256dh: string; auth: string }; brand: string };

export const pushConfigured = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
let ready = false;
function init() {
  if (ready || !pushConfigured()) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@localhost', process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  ready = true;
}

/** false when the push_subscriptions table is not in the database yet (schema not migrated). */
export async function pushTable(): Promise<boolean> {
  const [r] = await q<{ ok: boolean }>(`SELECT to_regclass('public.push_subscriptions') IS NOT NULL AS ok`);
  return r.ok;
}

export async function subscribe(sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }, brand: string, ua: string, user: string): Promise<void> {
  if (!sub.endpoint || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) throw new Error('bad subscription');
  if (sub.endpoint.length > 1000) throw new Error('bad subscription');
  await q(
    `INSERT INTO push_subscriptions (endpoint, keys, brand, user_agent, app_user) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (endpoint) DO UPDATE SET keys = EXCLUDED.keys, brand = EXCLUDED.brand, user_agent = EXCLUDED.user_agent,
       app_user = EXCLUDED.app_user, failures = 0`,
    [sub.endpoint, JSON.stringify({ p256dh: sub.keys.p256dh, auth: sub.keys.auth }), isBrand(brand) ? brand : 'all', ua.slice(0, 300), user],
  );
}
export async function unsubscribe(endpoint: string): Promise<void> {
  await q(`DELETE FROM push_subscriptions WHERE endpoint = $1`, [endpoint]);
}
export async function hasSubscription(endpoint: string): Promise<boolean> {
  if (!(await pushTable())) return false;
  return (await q(`SELECT 1 FROM push_subscriptions WHERE endpoint=$1`, [endpoint])).length > 0;
}

/**
 * Push to every device that follows this brand (or 'all') AND whose signed-in user may see the brand (lib/scope.ts):
 * a phone subscribed to "all" by James never gets Dan's pieces. brand null = a system notice for every device;
 * onlyUser narrows to one person's devices (the test push). Returns how many devices took it.
 */
export async function pushAll(p: PushPayload, brand: Brand | null = null, onlyUser: string | null = null): Promise<number> {
  if (!pushConfigured() || !(await pushTable())) return 0;
  init();
  const rows = await q<SubRow & { app_user: string | null }>(
    `SELECT endpoint, keys, brand, to_jsonb(s)->>'app_user' AS app_user FROM push_subscriptions s
     WHERE failures < 5 AND ($1::text IS NULL OR brand IN ('all', $1))`, [brand]);
  // a subscription from before per-user sessions has no user: it only counts in single-password mode
  const who = (r: { app_user: string | null }) => r.app_user || (process.env.APP_USERS ? null : SOLO_USER);
  const subs = rows.filter((r) => (!onlyUser || who(r) === onlyUser) && (!brand || userBrands(who(r)).includes(brand)));
  let ok = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(p), { TTL: 6 * 3600, urgency: 'normal', timeout: 10_000 });
      ok++;
      await q(`UPDATE push_subscriptions SET last_ok_at = now(), failures = 0 WHERE endpoint = $1`, [s.endpoint]);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await unsubscribe(s.endpoint); // the browser dropped it
      else await q(`UPDATE push_subscriptions SET failures = failures + 1 WHERE endpoint = $1`, [s.endpoint]);
      console.log('[push] send failed', code || (e as Error).message);
    }
  }));
  return ok;
}

/** Ready alerts: web push first, WhatsApp as the fallback (NOTIFY_READY). */
export async function alertReady(p: PushPayload, brand: Brand | null, dedupeKey: string): Promise<{ push: number; whatsapp: boolean }> {
  const mode = process.env.NOTIFY_READY || 'push';
  const push = mode === 'whatsapp' ? 0 : await pushAll(p, brand);
  const wa = mode === 'all' || mode === 'whatsapp' || (mode === 'both' && push === 0)
    ? await notify(`${p.title}\n${p.body}${process.env.APP_PUBLIC_URL ? `\n${process.env.APP_PUBLIC_URL.replace(/\/+$/, '')}${p.url || '/home'}` : ''}`, { dedupeKey, brand })
    : false;
  return { push, whatsapp: wa };
}
