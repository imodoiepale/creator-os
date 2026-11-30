'use client';
import { useEffect, useState } from 'react';
import { useReview } from './review';
import { IconBell } from './Icons';

type Info = { configured: boolean; table: boolean; publicKey: string | null; subscribed: boolean };
const b64 = (s: string) => {
  const p = (s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
};
const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = () => typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);
const standalone = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

/** "Notify me when pieces are ready": asks permission only on tap, subscribes this device to web push. */
export function PushToggle({ compact = false }: { compact?: boolean }) {
  const { brand, notify } = useReview();
  const [info, setInfo] = useState<Info | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>('default');

  useEffect(() => {
    if (!supported()) { setPerm('unsupported'); return; }
    setPerm(Notification.permission);
    (async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      const r = await fetch(`/api/push${sub ? `?endpoint=${encodeURIComponent(sub.endpoint)}` : ''}`, { cache: 'no-store' });
      const d = (await r.json()) as Info;
      setInfo(d);
      setOn(!!sub && d.subscribed);
    })().catch(() => {});
  }, []);

  const enable = async () => {
    if (!info?.publicKey) return;
    setBusy(true);
    try {
      const p = await Notification.requestPermission();
      setPerm(p);
      if (p !== 'granted') { notify('Notifications are blocked for this site: allow them in the browser settings', true); return; }
      const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register('/sw.js'));
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(info.publicKey) }));
      const r = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON(), brand }) });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error || `HTTP ${r.status}`);
      setOn(true);
      await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ test: true }) });
      notify('Notifications on: a test push is on its way');
    } catch (e) {
      notify(`Could not turn on notifications: ${(e as Error).message}`, true);
    } finally {
      setBusy(false);
    }
  };
  const disable = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch('/api/push', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setOn(false);
      notify('Notifications off on this device (WhatsApp alerts still come)');
    } finally {
      setBusy(false);
    }
  };

  let note = '';
  let can = true;
  if (perm === 'unsupported') { can = false; note = isIOS() && !standalone() ? 'On iPhone: Share → Add to Home Screen, open the app from there, then turn this on.' : 'This browser cannot receive push. WhatsApp alerts still come.'; }
  else if (info && !info.configured) { can = false; note = 'Not set up on the server yet (VAPID keys). WhatsApp alerts still come.'; }
  else if (info && !info.table) { can = false; note = 'Waiting for the database update (push_subscriptions). WhatsApp alerts still come.'; }
  else if (perm === 'denied') { can = false; note = 'Blocked in this browser\'s site settings. WhatsApp alerts still come.'; }

  return (
    <div className={`push-row ${compact ? 'compact' : ''} ${on ? 'on' : ''}`}>
      <span className="push-ic"><IconBell size={20} /></span>
      <div className="push-txt">
        <b>{on ? 'Ready alerts on this phone' : 'Notify me when pieces are ready'}</b>
        <span>{note || (on ? 'A push for each finished batch (WhatsApp if no phone gets it).' : 'A push when a batch or new pieces are ready to review.')}</span>
      </div>
      <button className={`switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label="Ready notifications" disabled={!can || busy || !info} onClick={() => void (on ? disable() : enable())}>
        <i />
      </button>
    </div>
  );
}
