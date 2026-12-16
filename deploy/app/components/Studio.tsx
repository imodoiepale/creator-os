'use client';
import { DEFAULT_BRAND, isBrand } from '@/lib/brands';
import { useMyBrands } from './me';
import { useNav } from './nav';
import { useEffect, useState } from 'react';
import type { Storyline } from '@/lib/storylines';
import type { StudioPiece } from '@/lib/studio';
import { api, timeAgo, withBrand } from './api';
import { BRANDS, type Brand } from '@/lib/brands';
import { BrandAvatar } from './BrandAvatar';
import { pending } from './AppHeader';
import { useReview } from './review';
import { IconCamera, IconCarousel, IconChevron, IconMusic, IconSparkle, IconUpload } from './Icons';
import { AnimatePresence } from 'motion/react';
import { SongSheet } from './SongSheet';

type Pair = { ok?: boolean; lag_s?: number; reason?: string; flags?: string[]; camera_only?: boolean };
type Upload = { id: string; title: string; brand: string; status: string; error: string | null; created_at: string; pieces: number; ready: number; track?: string | null; pair?: Pair | null };

/** James camera/screen pairing, in words. Null when the row is not a James track. */
function pairNote(u: Upload): { text: string; warn?: boolean; check?: boolean } | null {
  if (!u.track) return null;
  const p = u.pair || {};
  const check = !!p.flags?.some((f) => f === 'verify_offset' || f === 'lag_unknown');
  if (u.status === 'unmatched') return { text: `Needs pairing${p.reason ? `: ${p.reason}` : ''}`, warn: true };
  if (u.status === 'paired') return { text: `Screen paired with the camera${p.lag_s != null ? ` · lag ${p.lag_s.toFixed(2)} s` : ''}`, check };
  if (u.status === 'pairing') return { text: `Pairing ${u.track} with its partner…`, check };
  if (u.status === 'uploaded') return { text: `${u.track === 'camera' ? 'Camera' : 'Screen'} waiting for its ${u.track === 'camera' ? 'screen recording' : 'camera'}`, check };
  if (p.camera_only) return { text: 'Camera only (no screen recording)' };
  return check ? { text: `Check the offset${p.lag_s != null ? ` (lag ${p.lag_s.toFixed(2)} s)` : ''}`, check } : null;
}
const STEPS = ['Uploaded', 'Transcribing', 'Planning', 'Rendering', 'Ready to review'];
function stepOf(u: Upload): number {
  if (u.ready > 0 || u.status === 'done') return 4;
  if (u.status === 'rendering' || u.pieces > 0) return 3;
  if (u.status === 'planning') return 2;
  if (u.status === 'transcribing') return 1;
  return 0;
}

/** Create: Carousel Studio home. Pick a storyline, give a topic or paste a passage, Claude writes the slides. */
export function StudioHome() {
  const nav = useNav();
  const { notify, brand: current } = useReview();
  const [brand, setBrand] = useState<Brand>(isBrand(current) ? current : DEFAULT_BRAND);
  const [uploads, setUploads] = useState<Upload[] | null>(null);
  const [data, setData] = useState<{ storylines: Storyline[]; drafts: StudioPiece[]; ai: boolean } | null>(null);
  const [storyline, setStoryline] = useState('teaching');
  const [topic, setTopic] = useState('');
  const [brief, setBrief] = useState('');
  const [busy, setBusy] = useState<'ai' | 'blank' | null>(null);
  const [song, setSong] = useState(false);

  useEffect(() => {
    api.get<typeof data & object>(withBrand('/api/studio', current)).then(setData).catch((e) => notify(e.message, true));
    const load = () => api.get<{ uploads: Upload[] }>(withBrand('/api/uploads', current)).then((r) => setUploads(r.uploads)).catch(() => setUploads([]));
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [notify, current]);
  const mine = useMyBrands();
  useEffect(() => { setBrand(isBrand(current) ? current : DEFAULT_BRAND); }, [current]);
  useEffect(() => { if (mine.length && !mine.includes(brand)) setBrand(mine[0]); }, [mine, brand]);

  const create = async (ai: boolean) => {
    setBusy(ai ? 'ai' : 'blank');
    try {
      const r = await api.send<{ id: string }>('/api/studio', 'POST', { storyline, topic, brief, ai, brand });
      nav.push({ kind: 'editor', id: r.id });
      setBusy(null);
    } catch (e) {
      notify((e as Error).message, true);
      setBusy(null);
    }
  };
  const sl = data?.storylines.find((s) => s.id === storyline);
  const lines = (data?.storylines || [])
    .filter((s) => !s.brand || s.brand === 'both' || s.brand === brand || s.brand === DEFAULT_BRAND)
    .sort((a, b) => Number(b.brand === brand || (brand !== DEFAULT_BRAND && b.brand === 'both')) - Number(a.brand === brand || (brand !== DEFAULT_BRAND && a.brand === 'both')));

  return (
    <div className="page studio">
      <header className="appbar">
        <button className="appbar-btn" aria-label="Back" onClick={nav.pop}><IconChevron dir="left" /></button>
        <div className="appbar-title center"><b>Create</b></div>
        <span className="appbar-btn" />
      </header>

      <div className="quick-create">
        <button className="qc" onClick={() => nav.push({ kind: 'record' })}><span className="qc-ic is-rec"><IconCamera size={26} /></span><b>Record</b><span>Film now</span></button>
        <label className="qc">
          <span className="qc-ic"><IconUpload size={26} /></span><b>Upload</b><span>From library</span>
          <input type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { pending.file = f; nav.push({ kind: 'record', from: 'library' }); } }} />
        </label>
        <a href="#new-carousel" className="qc" onClick={(e) => { e.preventDefault(); document.getElementById('new-carousel')?.scrollIntoView({ behavior: 'smooth' }); }}><span className="qc-ic"><IconCarousel size={26} /></span><b>Carousel</b><span>Slides</span></a>
        <button className="qc" onClick={() => nav.push({ kind: 'characters' })}><span className="qc-ic"><IconSparkle size={26} /></span><b>Characters</b><span>UGC &amp; LoRA</span></button>
        <button className="qc" onClick={() => setSong(true)}><span className="qc-ic"><IconMusic size={26} /></span><b>Song</b><span>Lyric videos</span></button>
      </div>

      <AnimatePresence>{song && <SongSheet key="song" onClose={() => setSong(false)} />}</AnimatePresence>

      {uploads && uploads.length > 0 && (
        <>
          <h3 className="sec-h">In the workflow</h3>
          <div className="wf-list">
            {uploads.map((u) => (
              <div key={u.id} className="wf">
                <BrandAvatar brand={u.brand as Brand} size={30} />
                <div className="wf-body">
                  <b>{u.title}</b>
                  <div className="wf-steps">
                    {STEPS.map((s, i) => <i key={s} className={i <= stepOf(u) ? 'on' : ''} title={s} />)}
                  </div>
                  <PairLine u={u} />
                  <span className="muted tiny">{u.status === 'failed' ? `Failed: ${u.error || ''}` : STEPS[stepOf(u)]}{u.pieces ? ` · ${u.pieces} pieces, ${u.ready} ready` : ''} · {timeAgo(u.created_at)}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <section className="card" id="new-carousel">
        <h2 className="card-h"><IconCarousel size={22} /> New carousel</h2>
        <label className="lbl">For</label>
        <div className="brand-pick">
          {mine.map((b) => (
            <button key={b} className={`brand-opt ${brand === b ? 'on' : ''}`} onClick={() => { setBrand(b); const own = data?.storylines.find((s) => s.brand === b); if (own) setStoryline(own.id); }}>
              <BrandAvatar brand={b} size={30} />
              <span><b>{BRANDS[b].name}</b><i>{BRANDS[b].handle}</i></span>
            </button>
          ))}
        </div>
        <label className="lbl">Storyline</label>
        <div className="storylines">
          {lines.map((s) => (
            <button key={s.id} className={`sl ${storyline === s.id ? 'on' : ''}`} onClick={() => setStoryline(s.id)}>
              <b>{s.name}</b>
              {s.brand && s.brand !== 'both' && s.brand !== DEFAULT_BRAND ? <em className="sl-tag">{BRANDS[s.brand]?.name || s.brand}</em> : null}
              <span>{s.pitch}</span>
              <i>{s.slides.length} slides</i>
            </button>
          ))}
        </div>
        {sl && (
          <div className="sl-hooks">
            <span>Hooks that work:</span>
            {sl.hookFormulas.map((h) => (
              <button key={h} className="hook-chip" onClick={() => setTopic(h.replace(/\*/g, ''))}>{h.replace(/\*/g, '')}</button>
            ))}
          </div>
        )}
        <label className="lbl" htmlFor="topic">Topic or cover line</label>
        <input id="topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Why your mind always wants more" />
        <label className="lbl" htmlFor="brief">Passage from the video or book (optional, makes it Dan&apos;s words)</label>
        <textarea id="brief" rows={4} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Paste a transcript passage or notes…" />
        <div className="row2">
          <button className="btn-primary" disabled={!!busy || !data?.ai || !(topic || brief)} onClick={() => create(true)}>
            <IconSparkle size={20} /> {busy === 'ai' ? 'Writing…' : 'Write with Claude'}
          </button>
          <button className="btn-secondary" disabled={!!busy} onClick={() => create(false)}>{busy === 'blank' ? '…' : 'Blank template'}</button>
        </div>
        {data && !data.ai && <p className="warn">Writing needs ANTHROPIC_API_KEY or Hermes on the server. Blank templates work without either.</p>}
      </section>

      <h3 className="sec-h">Drafts & in progress</h3>
      {!data ? (
        <div className="empty small">Loading…</div>
      ) : data.drafts.length === 0 ? (
        <p className="muted pad">No drafts yet. Carousels the autopilot plans from Dan&apos;s videos also show up here until they are rendered.</p>
      ) : (
        <div className="drafts">
          {data.drafts.map((d) => (
            <button key={d.id} onClick={() => nav.push({ kind: 'editor', id: d.id })} className="draft">
              <div className="draft-thumb">
                {d.slides?.slides?.length ? <img src={`/api/carousel/${d.id}/slide/1?live=1&v=${encodeURIComponent(d.updated_at)}`} alt="" /> : null}
              </div>
              <div className="draft-body">
                <span className={`status ${d.render_error || d.status === 'qa_failed' ? 'bad' : d.draft ? 'wait' : 'busy'}`}>{d.status === 'qa_failed' ? 'QA failed' : d.render_error ? 'Render error' : d.draft ? 'Draft' : d.status === 'fix_requested' ? 'Fix requested' : 'Rendering…'}</span>
                <b>{d.title || d.hook || 'Untitled'}</b>
                {d.qa_issues?.length ? <span className="q-err">{d.qa_issues[0]}{d.qa_issues.length > 1 ? ` (+${d.qa_issues.length - 1})` : ''}</span> : null}
                <span className="muted">{d.slides?.slides.length || 0} slides · {d.source_title} · {timeAgo(d.updated_at)}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function PairLine({ u }: { u: Upload }) {
  const { notify } = useReview();
  const [lag, setLag] = useState<number>(u.pair?.lag_s ?? 0);
  const n = pairNote(u);
  if (!n) return null;
  const canNudge = ['uploaded', 'pairing'].includes(u.status) && u.pair?.lag_s != null;
  const save = async (v: number) => {
    setLag(v);
    const r = await fetch(`/api/uploads/${u.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'lag', lag_s: v }) });
    const d = (await r.json().catch(() => ({}))) as { error?: string };
    if (!r.ok) notify(d.error || `HTTP ${r.status}`, true);
    else notify(`Lag set to ${v.toFixed(2)} s on both recordings`);
  };
  return (
    <span className={`pair-note ${n.warn ? 'warn' : ''} ${n.check ? 'check' : ''}`}>
      {n.text}{n.check && !n.warn ? ' · check the offset' : ''}
      {canNudge && (
        <span className="lag-nudge">
          <button onClick={() => void save(lag - 0.1)} aria-label="Screen 0.1 s earlier">−0.1</button>
          <b>{lag.toFixed(2)} s</b>
          <button onClick={() => void save(lag + 0.1)} aria-label="Screen 0.1 s later">+0.1</button>
        </span>
      )}
    </span>
  );
}
