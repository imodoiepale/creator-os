'use client';
import { useState } from 'react';
import type { Piece } from '@/lib/types';
import { Sheet } from './Sheets';
import { useReview } from './review';

type V = { key: string; label?: string; url?: string | null };
type Reply = { variations?: V[]; credits_used?: number; quote?: { credits: number; plates?: number; model?: string }; error?: string };

/** Thumbnail variations (dan-thumbnails via Hermes). Free "keep" first; Higgsfield plates only after a quote Dan confirms. */
export function ThumbSheet({ piece, onClose, onUsed }: { piece: Piece; onClose: () => void; onUsed: (url: string | null) => void }) {
  const { notify } = useReview();
  const [busy, setBusy] = useState<string | null>(null);
  const [vars, setVars] = useState<V[]>([]);
  const [quote, setQuote] = useState<Reply['quote'] | null>(null);
  const [hint, setHint] = useState('');
  const call = async (body: object, label: string): Promise<Reply | null> => {
    setBusy(label);
    try {
      const r = await fetch(`/api/pieces/${piece.id}/thumbs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, hint }) });
      const d = (await r.json().catch(() => ({}))) as Reply;
      if (!r.ok || d.error) throw new Error(d.error || `HTTP ${r.status}`);
      return d;
    } catch (e) {
      notify((e as Error).message, true);
      return null;
    } finally {
      setBusy(null);
    }
  };
  const keep = async () => { const d = await call({ mode: 'keep' }, 'keep'); if (d?.variations) setVars(d.variations); };
  const getQuote = async () => { const d = await call({ mode: 'plates', quote: true }, 'quote'); if (d?.quote) setQuote(d.quote); };
  const plates = async () => {
    if (!quote) return;
    const d = await call({ mode: 'plates', confirm_credits: quote.credits }, 'plates');
    if (d?.variations) { setVars(d.variations); setQuote(null); notify(`Used ${d.credits_used ?? quote.credits} Higgsfield credits`); }
  };
  const use = async (v: V) => {
    const d = await call({ use: v.key }, 'use');
    if (d) { onUsed(v.url || null); notify('Thumbnail updated'); onClose(); }
  };
  return (
    <Sheet title="Thumbnail variations" onClose={onClose}>
      <p className="muted small">Made with the dan-thumbnails skill: Dan's cut-out on the right, 2-5 gold/white words on the left.</p>
      <input className="regen-hint" placeholder="Words or idea (optional): 'SILENCE CHANGED ME'…" value={hint} maxLength={200} onChange={(e) => setHint(e.target.value)} />
      <div className="regen-actions">
        <button className="btn-primary" disabled={!!busy} onClick={() => void keep()}>{busy === 'keep' ? 'Making… (1-3 min)' : '3 variations · free'}</button>
        <button className="btn-secondary" disabled={!!busy} onClick={() => void getQuote()}>{busy === 'quote' ? 'Pricing…' : 'New backgrounds…'}</button>
      </div>
      {quote && (
        <div className="thumb-quote" role="alert">
          <b>Higgsfield: about {quote.credits} credits</b>
          <span>{quote.plates || 3} background plates{quote.model ? ` · ${quote.model}` : ''}. Nothing is generated until you confirm.</span>
          <div className="regen-actions">
            <button className="btn-secondary" disabled={!!busy} onClick={() => setQuote(null)}>Cancel</button>
            <button className="btn-primary" disabled={!!busy} onClick={() => void plates()}>{busy === 'plates' ? 'Generating…' : `Generate for ~${quote.credits} credits`}</button>
          </div>
        </div>
      )}
      {vars.length > 0 && (
        <div className="thumb-grid">
          {vars.map((v) => (
            <button key={v.key} className="thumb-opt" disabled={!!busy} onClick={() => void use(v)}>
              {v.url ? <img src={v.url} alt={v.label || 'variation'} /> : <span>{v.key}</span>}
              <i>{v.label || 'Use this one'}</i>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}
