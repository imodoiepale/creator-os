'use client';
import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { BRAND_IDS, BRANDS, DEFAULT_BRAND, isBrand, type Brand } from '@/lib/brands';
import type { Character } from '@/lib/characters';
import { api, timeAgo, withBrand } from './api';
import { useNav } from './nav';
import { useReview } from './review';
import { Sheet } from './Sheets';
import { IconChevron, IconSparkle, IconUpload } from './Icons';

type Quote = { minutes: number; usd: number; gpu: string; usd_per_hour: number };

async function upload(url: string, fields: Record<string, string | Blob>): Promise<Record<string, string>> {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  const r = await fetch(url, { method: 'POST', body: fd });
  const d = (await r.json().catch(() => ({}))) as Record<string, string>;
  if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
  return d;
}

const STATUS: Record<string, string> = { draft: 'Needs consent', ready: 'Ready', training: 'Training…', trained: 'LoRA trained', failed: 'Training failed' };

/** Studio -> Characters: faces the factory may use. Refs, consent, train (with a quote a person approves). */
export function Characters() {
  const nav = useNav();
  const { notify, brand: current } = useReview();
  const [list, setList] = useState<Character[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [ugc, setUgc] = useState(false);
  const load = useCallback(() => {
    api.get<{ characters: Character[] }>(withBrand('/api/characters', current)).then((r) => setList(r.characters)).catch((e) => notify(e.message, true));
  }, [current, notify]);
  useEffect(() => {
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="page studio chars">
      <header className="appbar">
        <button className="appbar-btn" aria-label="Back" onClick={nav.pop}><IconChevron dir="left" /></button>
        <div className="appbar-title center"><b>Characters</b></div>
        <span className="appbar-btn" />
      </header>
      <div className="row2 pad">
        <button className="btn-primary" onClick={() => setUgc(true)}><IconSparkle size={20} /> New UGC</button>
        <button className="btn-secondary" onClick={() => setAdding(true)}>New character</button>
      </div>
      <p className="muted pad tiny">Every face needs owned or licensed images. A real person also needs a signed release; public figures are never used. Every video made here is marked AI-generated when it posts.</p>
      {!list ? <div className="empty small">Loading…</div> : list.length === 0 ? (
        <p className="muted pad">No characters yet.</p>
      ) : list.map((c) => <CharacterCard key={c.id} c={c} onChange={load} />)}
      <AnimatePresence>
        {adding && <NewCharacterSheet key="new" onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
        {ugc && <UgcSheet key="ugc" characters={list || []} onClose={() => setUgc(false)} />}
      </AnimatePresence>
    </div>
  );
}

function CharacterCard({ c, onChange }: { c: Character; onChange: () => void }) {
  const { notify } = useReview();
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [train, setTrain] = useState(false);
  const addRefs = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) await upload(`/api/characters/${c.id}`, { action: 'ref', file: f });
      notify(`${files.length} reference image(s) added`);
      onChange();
    } catch (e) { notify((e as Error).message, true); }
    setBusy(false);
  };
  const usable = c.kind === 'fictional' ? c.consent.rights === 'owned' || c.consent.rights === 'licensed' : !!c.consent.file_key;
  const training = c.loras.find((l) => l.status === 'queued' || l.status === 'training');
  return (
    <section className="card char">
      <h2 className="card-h">{c.name} <em className="sl-tag">{c.kind}</em> <span className={`status ${usable ? 'ok' : 'wait'}`}>{STATUS[c.status] || c.status}</span></h2>
      <span className="muted tiny">trigger <code>{c.trigger}</code> · {BRANDS[c.brand]?.name || c.brand} · {c.refs.length} refs · {timeAgo(c.created_at)}</span>
      <div className="char-refs">
        {c.refs.map((r) => (r.url ? <img key={r.id} src={r.url} alt="" /> : null))}
        <label className="char-add" aria-label="Add reference images">
          <IconUpload size={22} />
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden disabled={busy} onChange={(e) => void addRefs(e.target.files)} />
        </label>
      </div>
      {c.loras.slice(0, 2).map((l) => (
        <span key={l.id} className={`muted tiny ${l.status === 'failed' ? 'warn' : ''}`}>
          LoRA {l.base} · {l.steps} steps · {l.status}{l.cost_usd != null ? ` · $${l.cost_usd.toFixed(2)}` : ` · quoted $${l.quote_usd.toFixed(2)}`}{l.error ? ` · ${l.error}` : ''}
        </span>
      ))}
      <div className="row2">
        {c.kind === 'real' && <button className="btn-secondary sm" onClick={() => setConsent(true)}>{c.consent.file_key ? 'Replace release' : 'Add signed release'}</button>}
        <button className="btn-primary sm" disabled={!usable || !!training || c.refs.length < 4} onClick={() => setTrain(true)}
          title={c.refs.length < 4 ? 'At least 4 reference images' : !usable ? 'Consent first' : ''}>
          {training ? 'Training…' : 'Train LoRA'}
        </button>
      </div>
      <AnimatePresence>
        {consent && <ConsentSheet key="c" c={c} onClose={() => setConsent(false)} onDone={() => { setConsent(false); onChange(); }} />}
        {train && <TrainSheet key="t" c={c} onClose={() => setTrain(false)} onDone={() => { setTrain(false); onChange(); }} />}
      </AnimatePresence>
    </section>
  );
}

function NewCharacterSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { notify, brand: current } = useReview();
  const [f, setF] = useState({ brand: isBrand(current) ? current : DEFAULT_BRAND, name: '', trigger: '', kind: 'fictional', rights: 'owned', public_figure: false, voice_id: '' });
  const set = (k: string, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    try {
      await api.send('/api/characters', 'POST', f);
      onDone();
    } catch (e) { notify((e as Error).message, true); }
  };
  return (
    <Sheet title="New character" onClose={onClose}>
      <label className="lbl">For</label>
      <select value={f.brand} onChange={(e) => set('brand', e.target.value as Brand)}>{BRAND_IDS.map((b) => <option key={b} value={b}>{BRANDS[b].name}</option>)}</select>
      <label className="lbl" htmlFor="cn">Name</label>
      <input id="cn" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Nia" />
      <label className="lbl" htmlFor="ct">Trigger word (3-24 lowercase letters, digits, _)</label>
      <input id="ct" value={f.trigger} onChange={(e) => set('trigger', e.target.value.toLowerCase())} placeholder="nia_ugc" />
      <label className="lbl">Who is it?</label>
      <div className="row2">
        <button className={`btn-secondary sm ${f.kind === 'fictional' ? 'on' : ''}`} onClick={() => set('kind', 'fictional')}>Made up (AI person)</button>
        <button className={`btn-secondary sm ${f.kind === 'real' ? 'on' : ''}`} onClick={() => set('kind', 'real')}>A real person</button>
      </div>
      <label className="lbl">The reference images are</label>
      <select value={f.rights} onChange={(e) => set('rights', e.target.value)}>
        <option value="owned">ours (we made or shot them)</option><option value="licensed">licensed for this use</option><option value="unclear">not sure</option>
      </select>
      <label className="chk"><input type="checkbox" checked={f.public_figure} onChange={(e) => set('public_figure', e.target.checked)} /> This is a celebrity or public figure</label>
      {f.public_figure && <p className="warn">Public figures are never trained on or generated.</p>}
      {f.kind === 'real' && !f.public_figure && <p className="muted tiny">After saving, add the person&apos;s signed release. Nothing trains or generates before that.</p>}
      <label className="lbl" htmlFor="cv">Fish voice id (optional)</label>
      <input id="cv" value={f.voice_id} onChange={(e) => set('voice_id', e.target.value)} placeholder="from fish.audio" />
      <button className="btn-primary" disabled={!f.name || !f.trigger || f.public_figure} onClick={() => void save()}>Save character</button>
    </Sheet>
  );
}

function ConsentSheet({ c, onClose, onDone }: { c: Character; onClose: () => void; onDone: () => void }) {
  const { notify } = useReview();
  const [file, setFile] = useState<File | null>(null);
  const [by, setBy] = useState('');
  const [at, setAt] = useState(new Date().toISOString().slice(0, 10));
  const [rights, setRights] = useState('owned');
  const save = async () => {
    try {
      await upload(`/api/characters/${c.id}`, { action: 'consent', file: file!, by, at, rights });
      notify('Release on file');
      onDone();
    } catch (e) { notify((e as Error).message, true); }
  };
  return (
    <Sheet title={`Release for ${c.name}`} onClose={onClose}>
      <p className="muted tiny">The signed model release (PDF or a photo of it) that lets us train on and generate this person&apos;s likeness for ads.</p>
      <input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
      <label className="lbl" htmlFor="rb">Signed by</label>
      <input id="rb" value={by} onChange={(e) => setBy(e.target.value)} placeholder="Full name" />
      <label className="lbl" htmlFor="ra">Signed on</label>
      <input id="ra" type="date" value={at} onChange={(e) => setAt(e.target.value)} />
      <label className="lbl">Reference images are</label>
      <select value={rights} onChange={(e) => setRights(e.target.value)}><option value="owned">ours</option><option value="licensed">licensed</option></select>
      <button className="btn-primary" disabled={!file || !by.trim()} onClick={() => void save()}>Save release</button>
    </Sheet>
  );
}

function TrainSheet({ c, onClose, onDone }: { c: Character; onClose: () => void; onDone: () => void }) {
  const { notify } = useReview();
  const [steps, setSteps] = useState(3000);
  const [base, setBase] = useState<'klein-9b' | 'krea-2'>('klein-9b');
  const [q, setQ] = useState<Quote | null>(null);
  const [name, setName] = useState('');
  const [ok, setOk] = useState(false);
  useEffect(() => { api.get<{ quote: Quote }>(`/api/characters/${c.id}?steps=${steps}`).then((r) => setQ(r.quote)).catch(() => setQ(null)); }, [c.id, steps]);
  const go = async () => {
    try {
      await api.send(`/api/characters/${c.id}`, 'POST', { action: 'train', steps, rank: 16, base, approved_by: name, quote_usd: q?.usd });
      notify('Training queued: the GPU pod starts within a minute');
      onDone();
    } catch (e) { notify((e as Error).message, true); }
  };
  return (
    <Sheet title={`Train ${c.name}`} onClose={onClose}>
      <label className="lbl">Base model</label>
      <select value={base} onChange={(e) => setBase(e.target.value as 'klein-9b' | 'krea-2')}><option value="klein-9b">FLUX.2 Klein 9B</option><option value="krea-2">Krea 2</option></select>
      <label className="lbl">Steps: {steps}</label>
      <input type="range" min={1000} max={6000} step={250} value={steps} onChange={(e) => { setSteps(Number(e.target.value)); setOk(false); }} />
      {q && (
        <div className="quote">
          <b>${q.usd.toFixed(2)}</b> <span className="muted">about {q.minutes} min on a {q.gpu} at ${q.usd_per_hour}/h · {c.refs.length} images</span>
          <p className="muted tiny">A planning number, not a measurement. The pod stops itself when the LoRA is saved, and is killed after 4 hours at most.</p>
        </div>
      )}
      <label className="lbl" htmlFor="ap">Your name (approves this spend)</label>
      <input id="ap" value={name} onChange={(e) => setName(e.target.value)} />
      <label className="chk"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /> I approve spending about ${q?.usd.toFixed(2) ?? '…'} on RunPod for this run</label>
      <button className="btn-primary" disabled={!q || !ok || !name.trim()} onClick={() => void go()}>Start training</button>
    </Sheet>
  );
}

const ENGINES = {
  one_image: [['h3', 'Talking video (MiniMax H3, image + voice)'], ['wan22', 'Moving shot (WAN 2.2 I2V)'], ['headswap', 'Head swap (Klein)']],
  character: [['refmod', 'RefMod (from the refs)'], ['lora', 'Character LoRA (trained)']],
} as const;

/** "New UGC": one image or a saved character, the product, the angle, the voice, format and count. */
export function UgcSheet({ characters, onClose }: { characters: Character[]; onClose: () => void }) {
  const { notify, brand: current } = useReview();
  const [mode, setMode] = useState<'one_image' | 'character'>(characters.some((c) => c.status === 'ready' || c.status === 'trained') ? 'character' : 'one_image');
  const [engine, setEngine] = useState<string>(mode === 'character' ? 'refmod' : 'h3');
  const usable = characters.filter((c) => c.status === 'ready' || c.status === 'trained');
  const [cid, setCid] = useState(usable[0]?.id || '');
  const [image, setImage] = useState<string | null>(null);
  const [who, setWho] = useState<'fictional' | 'real'>('fictional');
  const [release, setRelease] = useState<string | null>(null);
  const [by, setBy] = useState('');
  const [mine, setMine] = useState(false);
  const [product, setProduct] = useState('');
  const [angle, setAngle] = useState('problem → solution, honest first-person');
  const [voice, setVoice] = useState('');
  const [format, setFormat] = useState<'9x16' | '16x9' | '4x5'>('9x16');
  const [count, setCount] = useState(3);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setEngine(mode === 'character' ? 'refmod' : 'h3'); }, [mode]);
  const send = async () => {
    setBusy(true);
    try {
      const subject = { kind: who, public_figure: false, consent: { rights: mine ? 'owned' : 'unclear', ...(who === 'real' ? { file_key: release, by, at: new Date().toISOString() } : {}) } };
      const r = await api.send<{ pieces: number }>('/api/ugc', 'POST', {
        brand: isBrand(current) ? current : DEFAULT_BRAND, mode, engine, character_id: cid, image_key: image, subject, product, angle, voice_id: voice, format, count,
      });
      notify(`${r.pieces} UGC piece(s) queued: script, voice, then the GPU`);
      onClose();
    } catch (e) { notify((e as Error).message, true); }
    setBusy(false);
  };
  const selected = characters.find((c) => c.id === cid);
  const ready = product.trim() && (mode === 'character' ? !!cid && (engine !== 'lora' || selected?.status === 'trained')
    : !!image && mine && (who === 'fictional' || (!!release && !!by.trim())));
  return (
    <Sheet title="New UGC" onClose={onClose}>
      <div className="row2">
        <button className={`btn-secondary sm ${mode === 'one_image' ? 'on' : ''}`} onClick={() => setMode('one_image')}>One image</button>
        <button className={`btn-secondary sm ${mode === 'character' ? 'on' : ''}`} onClick={() => setMode('character')} disabled={!usable.length}>Saved character</button>
      </div>
      {mode === 'character' ? (
        <>
          <label className="lbl">Character</label>
          <select value={cid} onChange={(e) => setCid(e.target.value)}>{usable.map((c) => <option key={c.id} value={c.id}>{c.name} ({STATUS[c.status]})</option>)}</select>
        </>
      ) : (
        <>
          <label className="lbl">The image</label>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) try { setImage((await upload('/api/ugc', { file: f })).image_key); } catch (err) { notify((err as Error).message, true); }
          }} />
          <label className="lbl">The person in it is</label>
          <div className="row2">
            <button className={`btn-secondary sm ${who === 'fictional' ? 'on' : ''}`} onClick={() => setWho('fictional')}>AI-made / fictional</button>
            <button className={`btn-secondary sm ${who === 'real' ? 'on' : ''}`} onClick={() => setWho('real')}>A real person</button>
          </div>
          {who === 'real' && (
            <>
              <label className="lbl">Their signed release</label>
              <input type="file" accept="application/pdf,image/*" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) try { setRelease((await upload('/api/ugc', { action: 'consent', file: f })).file_key); } catch (err) { notify((err as Error).message, true); }
              }} />
              <input value={by} onChange={(e) => setBy(e.target.value)} placeholder="Signed by (full name)" />
            </>
          )}
          <label className="chk"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> We own or licensed this image, and it is not a celebrity</label>
        </>
      )}
      <label className="lbl">Engine</label>
      <select value={engine} onChange={(e) => setEngine(e.target.value)}>{ENGINES[mode].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <label className="lbl" htmlFor="up">Product or offer</label>
      <textarea id="up" rows={2} value={product} onChange={(e) => setProduct(e.target.value)} placeholder="DepthMe app: 5-minute guided journaling before bed" />
      <label className="lbl" htmlFor="ua">Script angle</label>
      <input id="ua" value={angle} onChange={(e) => setAngle(e.target.value)} />
      <label className="lbl" htmlFor="uv">Fish voice id (optional; the character&apos;s voice by default)</label>
      <input id="uv" value={voice} onChange={(e) => setVoice(e.target.value)} />
      <div className="row2">
        <select value={format} onChange={(e) => setFormat(e.target.value as '9x16')} aria-label="Format"><option value="9x16">9:16</option><option value="4x5">4:5</option><option value="16x9">16:9</option></select>
        <select value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="How many">{[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n} variant{n > 1 ? 's' : ''}</option>)}</select>
      </div>
      <p className="muted tiny">Opus writes each script from library/ugc/RULES.md, Fish voices it, the GPU makes the video. It lands in the feed for a swipe, marked AI-generated.</p>
      <button className="btn-primary" disabled={!ready || busy} onClick={() => void send()}><IconSparkle size={20} /> {busy ? 'Queuing…' : `Make ${count}`}</button>
    </Sheet>
  );
}
