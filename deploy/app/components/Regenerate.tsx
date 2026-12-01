'use client';
import { useEffect, useRef, useState } from 'react';
import type { Piece } from '@/lib/types';
import { Sheet } from './Sheets';
import { useReview } from './review';
import { IconSparkle } from './Icons';

export type TextField = 'title' | 'description' | 'caption' | 'hashtags' | 'tags';
export interface PieceText { title: string | null; description: string; caption: string | null; hashtags: string[]; tags: string }
type Versions = Partial<Record<TextField, { v: string; at: string }[]>>;

export const textOf = (p: Piece): PieceText => ({
  title: p.title, caption: p.caption, hashtags: p.hashtags,
  description: String((p.meta as { description?: string } | null)?.description || ''),
  tags: String((p.meta as { tags?: string } | null)?.tags || ''),
});
const show = (t: PieceText, f: TextField) =>
  f === 'hashtags' ? t.hashtags.map((x) => '#' + x).join(' ') : f === 'description' ? t.description : f === 'tags' ? t.tags : (t[f] as string | null) || '';

export function fieldsFor(p: Piece): { id: TextField; label: string }[] {
  const out: { id: TextField; label: string }[] = [];
  if (p.format !== '4x5') out.push({ id: 'title', label: 'Title' }, { id: 'description', label: 'YouTube description' });
  out.push({ id: 'caption', label: 'Caption' }, { id: 'hashtags', label: 'Hashtags' });
  if (p.format !== '4x5') out.push({ id: 'tags', label: 'SEO tags' });
  return out;
}

/**
 * Regenerate one field with Hermes. The new text streams in under the current one; "Use it" saves it (the old
 * text stays in the piece's history and the toast has UNDO), "Again" writes another, earlier versions restore.
 */
export function RegenSheet({ piece, text, initial, onClose, onSaved }: {
  piece: Piece; text: PieceText; initial: TextField; onClose: () => void; onSaved: (f: TextField, value: string | string[]) => void;
}) {
  const { notify, undoable } = useReview();
  const fields = fieldsFor(piece);
  const [field, setField] = useState<TextField>(fields.some((f) => f.id === initial) ? initial : fields[0].id);
  const [hint, setHint] = useState('');
  const [out, setOut] = useState('');
  const [final, setFinal] = useState<string | string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [alts, setAlts] = useState<string[]>([]);
  const abort = useRef<AbortController | null>(null);
  const versions = ((piece.meta as { text_versions?: Versions } | null)?.text_versions || {})[field] || [];

  const run = async () => {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setBusy(true); setOut(''); setFinal(null); setErr(null); setAlts([]);
    try {
      const r = await fetch(`/api/pieces/${piece.id}/regen`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ field, hint }), signal: ac.signal,
      });
      if (!r.ok || !r.body) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error || `HTTP ${r.status}`);
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let all = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        all += dec.decode(value, { stream: true });
        const cut = all.indexOf('\u0000');
        setOut(cut >= 0 ? all.slice(0, cut) : all);
      }
      const cut = all.indexOf('\u0000');
      const tail = cut >= 0 ? (JSON.parse(all.slice(cut + 1)) as { value?: string | string[]; error?: string; alternatives?: string[] }) : { value: all };
      if (tail.error) throw new Error(tail.error);
      setFinal(tail.value ?? null);
      setAlts(tail.alternatives || []);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => () => abort.current?.abort(), []);
  // start right away for the field the user tapped
  const started = useRef(false);
  useEffect(() => { if (!started.current) { started.current = true; void run(); } }); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (value: string | string[], label: string) => {
    const before = show(text, field);
    const r = await fetch(`/api/pieces/${piece.id}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'text', field, value }),
    });
    const d = (await r.json().catch(() => ({}))) as { error?: string; after?: string };
    if (!r.ok) { notify(d.error || `HTTP ${r.status}`, true); return; }
    const after = field === 'hashtags' ? (Array.isArray(value) ? value : String(d.after || '').split(/\s+/).map((x) => x.replace(/^#/, '')).filter(Boolean)) : String(d.after ?? value);
    onSaved(field, after);
    onClose();
    const name = fields.find((f) => f.id === field)?.label || field;
    undoable(`${name} ${label}`, async () => {
      const back = field === 'hashtags' ? before.split(/\s+/).map((x) => x.replace(/^#/, '')).filter(Boolean) : before;
      const u = await fetch(`/api/pieces/${piece.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'text', field, value: back }) });
      if (!u.ok) throw new Error(((await u.json().catch(() => ({}))) as { error?: string }).error || `HTTP ${u.status}`);
      onSaved(field, back);
    });
  };

  const current = show(text, field);
  const shown = final !== null ? (Array.isArray(final) ? final.map((x) => '#' + x).join(' ') : final) : out.replace(/\n?\{[\s\S]*$/, '');
  return (
    <Sheet title="Regenerate with Hermes" onClose={onClose}>
      <div className="seg scroll regen-seg" role="tablist">
        {fields.map((f) => (
          <button key={f.id} role="tab" aria-selected={field === f.id} className={field === f.id ? 'on' : ''}
            onClick={() => { if (f.id !== field) { abort.current?.abort(); setField(f.id); setOut(''); setFinal(null); setErr(null); started.current = false; } }}>
            {f.label}
          </button>
        ))}
      </div>

      <label className="lbl">Now</label>
      <p className={`regen-old ${field === 'hashtags' ? 'tags' : ''}`}>{current || <i>empty</i>}</p>

      <label className="lbl">New {busy ? <span className="hint">Hermes is writing…</span> : null}</label>
      <div className={`regen-new ${busy ? 'busy' : ''} ${field === 'hashtags' ? 'tags' : ''}`} aria-live="polite">
        {shown || (busy ? '' : err ? '' : '…')}
        {busy && <span className="caret" />}
      </div>
      {err && <p className="q-err">{err}</p>}
      {alts.length > 0 && (
        <div className="regen-alts" aria-label="Other title ideas">
          {alts.map((a) => <button key={a} className={final === a ? 'on' : ''} onClick={() => setFinal(a)}>{a}</button>)}
        </div>
      )}

      <input className="regen-hint" placeholder="Direction (optional): shorter, add the word 'anxiety', more curious…" value={hint} maxLength={300}
        onChange={(e) => setHint(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void run(); }} />
      <div className="regen-actions">
        <button className="btn-secondary" disabled={busy} onClick={() => void run()}><IconSparkle size={16} /> Again</button>
        <button className="btn-primary" disabled={busy || final === null || !shown.trim()} onClick={() => void save(final!, 'updated')}>Use it</button>
      </div>

      {versions.length > 0 && (
        <>
          <label className="lbl">Earlier versions</label>
          <ul className="regen-versions">
            {versions.map((v, i) => (
              <li key={i}>
                <p>{v.v}</p>
                <button className="btn-secondary sm" onClick={() => void save(field === 'hashtags' ? v.v.split(/\s+/).map((x) => x.replace(/^#/, '')).filter(Boolean) : v.v, 'restored')}>Restore</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}
