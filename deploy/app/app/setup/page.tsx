'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Status } from '@/lib/setup';

// /setup: the onboarding checklist (P8). Data from /api/setup/status; keys are never typed here: each step shows
// the terminal command to run on the server (creatoros connect <id>), which asks for the key hidden and checks it.
type Data = { done: number; total: number; items: Status[] };
const GROUPS: [Status['group'], string][] = [['core', 'Server'], ['content', 'Making content'], ['publish', 'Publishing'], ['alerts', 'Alerts']];

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button className="setup-copy" onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}>
      <code>{text}</code><span>{done ? 'copied' : 'copy'}</span>
    </button>
  );
}

function WhatsAppQr() {
  const [s, setS] = useState<{ state: string; qr: string | null } | null>(null);
  const load = useCallback(() => fetch('/api/setup/whatsapp').then((r) => r.json()).then(setS).catch(() => setS({ state: 'unknown', qr: null })), []);
  useEffect(() => { load(); const t = setInterval(load, 20_000); return () => clearInterval(t); }, [load]);
  if (!s) return <p className="muted">Loading WhatsApp…</p>;
  if (s.state === 'open') return <p className="setup-ok">WhatsApp is linked.</p>;
  if (!s.qr) return <p className="muted">No QR yet. Run the command above on the server first, then this refreshes on its own.</p>;
  return (
    <div className="setup-qr">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={s.qr} alt="WhatsApp link QR code" width={240} height={240} />
      <p className="muted">WhatsApp → Settings → Linked devices → Link a device. The code renews every 20 s.</p>
    </div>
  );
}

export default function Setup() {
  const [data, setData] = useState<Data | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const load = useCallback(() => fetch('/api/setup/status').then((r) => (r.ok ? r.json() : Promise.reject())).then((d: Data) => {
    setData(d);
    setErr(false);
    setOpen((o) => o ?? d.items.find((i) => !i.ok && !i.optional)?.id ?? null);
  }).catch(() => setErr(true)), []);
  useEffect(() => { load(); }, [load]);

  return (
    <main className="setup">
      <header>
        <a href="/home" className="muted">← App</a>
        <h1>Set up</h1>
        {data && <p className="muted">{data.done} of {data.total} required steps done{data.done === data.total ? ' · all green' : ''}</p>}
        {data && <div className="setup-bar"><i style={{ width: `${(100 * data.done) / data.total}%` }} /></div>}
        <p className="note">Keys are never typed into this page. Each step shows a command: run it in your terminal on the server; it asks for the key hidden and checks it before saving. <button className="linkish" onClick={load}>Check again</button></p>
      </header>
      {err && <p className="warn">Could not load the checklist. Is the database up? Run creatoros doctor on the server.</p>}
      {data && GROUPS.map(([g, label]) => (
        <section key={g}>
          <h2>{label}</h2>
          {data.items.filter((i) => i.group === g).map((i) => (
            <div key={i.id} className={`setup-item ${i.ok ? 'is-ok' : ''}`}>
              <button className="setup-row" aria-expanded={open === i.id} onClick={() => setOpen(open === i.id ? null : i.id)}>
                <span className="setup-dot" aria-hidden>{i.ok ? '✓' : i.optional ? '○' : '!'}</span>
                <span className="setup-name">{i.name}{i.optional && <em> optional</em>}<small>{i.detail || (i.ok ? 'ready' : '')}</small></span>
              </button>
              {open === i.id && (
                <div className="setup-guide">
                  <ol>{i.guide.steps.map((s, n) => <li key={n}>{s}</li>)}</ol>
                  {i.guide.links.length > 0 && <p className="setup-links">{i.guide.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer noopener">{l.label} ↗</a>)}</p>}
                  {i.guide.command && <Copy text={i.guide.command} />}
                  {i.id === 'whatsapp' && <WhatsAppQr />}
                </div>
              )}
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
