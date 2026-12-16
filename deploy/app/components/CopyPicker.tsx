'use client';
import { useState } from 'react';
import type { Piece } from '@/lib/types';

type Set = { ok?: boolean; model?: string; titles?: string[]; captions?: string[]; hashtags?: string[]; ms?: number; limited?: boolean; error?: string };
type Copy = { opus?: Set; free?: Set; picked?: { title?: { writer: string; i: number }; caption?: { writer: string; i: number } }; template?: boolean };
const WRITERS = [['opus', 'Claude Opus 5.5'], ['free', 'Free model']] as const;

/** Both writers' 3 titles + 3 captions, side by side. Tap one to use it (it becomes the post's text). */
export function CopyPicker({ piece, onUse }: { piece: Piece; onUse: (field: 'title' | 'caption', value: string, tags?: string[]) => void }) {
  const [copy, setCopy] = useState<Copy | undefined>(piece.meta?.copy as Copy | undefined);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const pick = async (field: 'title' | 'caption', writer: 'opus' | 'free', i: number) => {
    setBusy(`${field}${writer}${i}`); setErr(null);
    const r = await fetch(`/api/pieces/${piece.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'pick', field, writer, i }) });
    setBusy(null);
    if (!r.ok) { setErr((await r.json().catch(() => ({}))).error || 'Could not save'); return; }
    const set = copy?.[writer];
    onUse(field, (field === 'title' ? set?.titles : set?.captions)?.[i] || '', field === 'caption' ? set?.hashtags?.map((h) => h.replace(/^#/, '')) : undefined);
    setCopy((c) => ({ ...c, picked: { ...(c?.picked || {}), [field]: { writer, i } } }));
  };
  const again = async () => {
    setBusy('again');
    await fetch(`/api/pieces/${piece.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'recopy' }) });
    setBusy(null); setCopy(undefined);
  };

  if (!copy) return <p className="copy-wait">✍️ Both writers are drafting titles and captions…</p>;
  if (!open) {
    const n = WRITERS.filter(([w]) => copy[w]?.ok).length;
    return <button className="copy-open" onClick={() => setOpen(true)}>✍️ {n * 3} titles · {n * 3} captions from {n} writer{n === 1 ? '' : 's'} · choose</button>;
  }
  const writers = copy.template ? [['free', 'Ready-made'] as const] : WRITERS; // lyric videos: fixed texts, no writer ran
  const on = (f: 'title' | 'caption', w: string, i: number) => copy.picked?.[f]?.writer === w && copy.picked?.[f]?.i === i;
  return (
    <div className="copy-pick">
      <div className="copy-cols">
        {writers.map(([w, label]) => {
          const s = copy[w];
          return (
            <section key={w} className="copy-col">
              <h4>{label}{s?.ms ? <small>{(s.ms / 1000).toFixed(1)} s</small> : null}</h4>
              {!s ? <p className="copy-note">Waiting…</p>
                : s.limited ? <p className="copy-note">Claude usage limit reached. Retrying automatically after it resets.</p>
                : !s.ok ? <p className="copy-note">Failed: {s.error}</p>
                : (
                  <>
                    <p className="copy-lbl">Titles</p>
                    {s.titles!.map((t, i) => (
                      <button key={i} className={`copy-opt t ${on('title', w, i) ? 'on' : ''}`} disabled={!!busy} onClick={() => pick('title', w, i)}>{t}</button>
                    ))}
                    <p className="copy-lbl">Captions</p>
                    {s.captions!.map((c, i) => (
                      <button key={i} className={`copy-opt ${on('caption', w, i) ? 'on' : ''}`} disabled={!!busy} onClick={() => pick('caption', w, i)}>{c}</button>
                    ))}
                    {s.hashtags?.length ? <p className="copy-tags">{s.hashtags.join(' ')}</p> : null}
                  </>
                )}
            </section>
          );
        })}
      </div>
      {err && <p className="warn">{err}</p>}
      <div className="copy-foot">
        <button className="btn-secondary" disabled={!!busy} onClick={again}>Write again</button>
        <button className="btn-secondary" onClick={() => setOpen(false)}>Done</button>
      </div>
    </div>
  );
}
