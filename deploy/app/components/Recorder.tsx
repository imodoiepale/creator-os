'use client';
import { DEFAULT_BRAND, isBrand } from '@/lib/brands';
import { useMyBrands } from './me';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNav } from './nav';
import { m } from 'motion/react';
import { BRANDS, type Brand } from '@/lib/brands';
import { api, fmtDur } from './api';
import { useReview } from './review';
import { pending } from './AppHeader';
import { VideoPlayer } from './VideoPlayer';
import { BrandAvatar } from './BrandAvatar';
import { IconCamera, IconFlip, IconUpload, IconX } from './Icons';

type Stage = 'camera' | 'recording' | 'review' | 'uploading' | 'done' | 'nocam';
const CHUNK_RETRIES = 4;
const PARALLEL = 6; // 8 MB parts in flight per file

function pickMime(): string {
  const c = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return c.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) || '';
}

/** Record or pick a video, then send it into the autopilot (chunked upload -> source -> transcribe job). */
export function Recorder({ from }: { from?: 'library' }) {
  const nav = useNav();
  const { brand: current, notify } = useReview();
  const [stage, setStage] = useState<Stage>('camera');
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [secs, setSecs] = useState(0);
  const [dur, setDur] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const mine = useMyBrands();
  const [brand, setBrand] = useState<Brand>(isBrand(current) ? current : DEFAULT_BRAND);
  useEffect(() => { if (mine.length && !mine.includes(brand)) setBrand(mine[0]); }, [mine, brand]);
  const [track, setTrack] = useState<'camera' | 'screen'>('camera');
  // brands with tracks: the OTHER recording of the same session (camera + screen), sent together and paired
  const [second, setSecond] = useState<File | null>(null);
  const [secondUrl, setSecondUrl] = useState<string | null>(null);
  const other = track === 'camera' ? 'screen' : 'camera';
  const trackName = (t: 'camera' | 'screen') => (t === 'camera' ? 'Camera (me talking)' : 'Screen recording');
  const [pct, setPct] = useState(0);
  const [rate, setRate] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const live = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const t0 = useRef(0);
  const abort = useRef(false);

  const stopStream = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };

  const startCamera = useCallback(async (mode: 'user' | 'environment') => {
    stopStream();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return setStage('nocam');
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1080 }, height: { ideal: 1920 }, frameRate: { ideal: 30 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      stream.current = s;
      if (live.current) { live.current.srcObject = s; await live.current.play().catch(() => {}); }
      setStage('camera');
    } catch {
      setStage('nocam');
    }
  }, []);

  const adopt = (f: File) => {
    stopStream();
    setFile(f);
    setUrl(URL.createObjectURL(f));
    setTitle((t) => t || f.name.replace(/\.[^.]+$/, '').slice(0, 80) || `Recorded ${new Date().toLocaleString()}`);
    setStage('review');
  };

  useEffect(() => {
    if (from === 'library' && pending.file) {
      const f = pending.file;
      pending.file = null;
      adopt(f);
    } else void startCamera('user');
    return () => stopStream();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (stage !== 'recording') return;
    const t = setInterval(() => setSecs(Math.floor((Date.now() - t0.current) / 1000)), 250);
    return () => clearInterval(t);
  }, [stage]);

  const record = () => {
    if (!stream.current) return;
    const mime = pickMime();
    const r = new MediaRecorder(stream.current, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 160_000 });
    chunks.current = [];
    r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
    r.onstop = () => {
      const type = r.mimeType || mime || 'video/mp4';
      const ext = type.includes('mp4') ? 'mp4' : 'webm';
      const f = new File(chunks.current, `recording-${Date.now()}.${ext}`, { type: type.split(';')[0] });
      setDur((Date.now() - t0.current) / 1000);
      adopt(f);
    };
    r.start(1000);
    rec.current = r;
    t0.current = Date.now();
    setSecs(0);
    setStage('recording');
  };
  const stop = () => rec.current?.state === 'recording' && rec.current.stop();

  /** chunked upload of one file -> source row. Progress spans every file of this send (done0 = bytes before it). */
  const sendFile = async (f: File, trk: 'camera' | 'screen' | undefined, name: string, prog: { sent: number; total: number; began: number }) => {
    const start = await api.send<{ id: string; chunk: number; direct: boolean }>('/api/uploads', 'POST', {
      filename: f.name, type: f.type || 'video/mp4', size: f.size, title: name, brand, duration_s: f === file ? dur : null, track: trk,
    });
    const parts = Math.ceil(f.size / start.chunk);
    const etags: Record<string, string> = {};
    const urls = new Map<number, string>();
    let direct = start.direct;
    let signing: Promise<void> | null = null;
    const tick = (bytes: number) => {
      prog.sent += bytes;
      setPct(Math.round((prog.sent / prog.total) * 100));
      setRate(`${(prog.sent / 1e6).toFixed(0)} / ${(prog.total / 1e6).toFixed(0)} MB · ${(prog.sent / 1e6 / Math.max(1, (Date.now() - prog.began) / 1000)).toFixed(1)} MB/s`);
    };
    // presigned part URLs, 50 at a time, shared by the parallel senders
    const urlFor = async (n: number): Promise<string | null> => {
      for (let tries = 0; !urls.has(n) && tries < 3; tries++) {
        signing ??= api.get<{ urls: { n: number; url: string }[] }>(`/api/uploads/${start.id}?from=${n}&to=${n + 49}`)
          .then((r) => { r.urls.forEach((x) => urls.set(x.n, x.url)); }).finally(() => { signing = null; });
        await signing;
      }
      return urls.get(n) || null;
    };
    const putPart = async (n: number) => {
      const blob = f.slice((n - 1) * start.chunk, Math.min(f.size, n * start.chunk));
      // 1) straight to R2 with a presigned part URL (needs the bucket's CORS rule: PUT + expose ETag)
      const url = direct ? await urlFor(n) : null;
      if (url) {
        for (let a = 0; a < 3; a++) {
          const res = await fetch(url, { method: 'PUT', body: blob }).catch(() => null);
          const tag = res?.ok ? res.headers.get('ETag') : null;
          if (tag) { etags[n] = tag; tick(blob.size); return; }
          if (res?.ok) break; // uploaded but ETag hidden by CORS: switch to the app path
          await new Promise((w) => setTimeout(w, 800 * (a + 1)));
        }
        direct = false; // fall back to uploading through the app for the rest
      }
      // 2) through the app (local mode, or R2 CORS not set up yet)
      for (let a = 0; ; a++) {
        const res = await fetch(`/api/uploads/${start.id}?n=${n}`, { method: 'PUT', body: blob, headers: { 'Content-Type': 'application/octet-stream' } }).catch(() => null);
        if (res?.ok) break;
        if (res?.status === 410) throw new Error('The server restarted during the upload. Tap Send again.');
        if (a >= CHUNK_RETRIES) throw new Error('Upload keeps failing: check the connection and try again.');
        await new Promise((ok) => setTimeout(ok, 800 * (a + 1)));
      }
      tick(blob.size);
    };
    // PARALLEL parts in flight at once: one-at-a-time waited a full round trip per 8 MB part
    let next = 1;
    const sender = async () => {
      while (next <= parts) {
        if (abort.current) throw new Error('cancelled');
        await putPart(next++);
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, parts) }, sender));
    await api.send(`/api/uploads/${start.id}`, 'POST', { action: 'complete', parts, etags });
  };

  const upload = async () => {
    if (!file) return;
    setStage('uploading');
    setErr(null);
    abort.current = false;
    try {
      const tracks = !!BRANDS[brand]?.tracks?.length;
      // Both takes get the same title + their track: the orchestrator pairs a camera with the screen whose
      // title stem matches (pair_sources), sets pair_id on both and edits them as one video.
      const jobs: [File, 'camera' | 'screen' | undefined, string][] = tracks
        ? [[file, track, `${title.trim()} - ${track}`], ...(second ? [[second, other, `${title.trim()} - ${other}`] as [File, 'camera' | 'screen', string]] : [])]
        : [[file, undefined, title.trim()]];
      // camera + screen go up at the same time; progress counts bytes across both
      const prog = { sent: 0, total: jobs.reduce((n, [f]) => n + f.size, 0), began: Date.now() };
      await Promise.all(jobs.map(([f, trk, name]) => sendFile(f, trk, name, prog)));
      setStage('done');
    } catch (e) {
      setErr((e as Error).message);
      setStage('review');
    }
  };

  const close = () => { stopStream(); nav.pop(); };

  return (
    <div className="rec">
      <header className="rec-top">
        <button className="rec-x" onClick={close} aria-label="Close"><IconX /></button>
        <b>{stage === 'review' || stage === 'uploading' ? 'New video' : stage === 'done' ? 'Sent' : 'Record'}</b>
        <span className="rec-x" />
      </header>

      {(stage === 'camera' || stage === 'recording') && (
        <>
          <video ref={live} className={`rec-live ${facing === 'user' ? 'mirror' : ''}`} playsInline muted autoPlay />
          {stage === 'recording' && <div className="rec-timer"><i />{fmtDur(secs)}</div>}
          <div className="rec-controls">
            <label className="rec-side" aria-label="Pick from library">
              <IconUpload />
              <input type="file" accept="video/*" hidden onChange={(e) => e.target.files?.[0] && adopt(e.target.files[0])} />
            </label>
            <button className={`rec-btn ${stage === 'recording' ? 'on' : ''}`} onClick={stage === 'recording' ? stop : record} aria-label={stage === 'recording' ? 'Stop' : 'Record'}>
              <m.span className="rec-dot" animate={{ borderRadius: stage === 'recording' ? 8 : 40, scale: stage === 'recording' ? 0.55 : 1 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }} />
            </button>
            <button className="rec-side" disabled={stage === 'recording'} onClick={() => { const f = facing === 'user' ? 'environment' : 'user'; setFacing(f); void startCamera(f); }} aria-label="Flip camera"><IconFlip /></button>
          </div>
        </>
      )}

      {stage === 'nocam' && (
        <div className="rec-nocam">
          <IconCamera size={48} />
          <p>The in-app camera isn&apos;t available here (it needs camera permission over HTTPS). Use the iPhone camera instead; the video comes straight back here.</p>
          <label className="btn-primary big">
            Open camera
            <input type="file" accept="video/*" capture="user" hidden onChange={(e) => e.target.files?.[0] && adopt(e.target.files[0])} />
          </label>
          <label className="btn-secondary big">
            Choose from library
            <input type="file" accept="video/*" hidden onChange={(e) => e.target.files?.[0] && adopt(e.target.files[0])} />
          </label>
        </div>
      )}

      {(stage === 'review' || stage === 'uploading') && url && (
        <div className="rec-review">
          <VideoPlayer src={url} poster={null} duration={dur} aspect="9 / 16" />
          <div className="card">
            <label className="lbl">Title (what is this video?)</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Morning talk about attention" disabled={stage === 'uploading'} />
            <label className="lbl">For which account</label>
            <div className="brand-pick">
              {mine.map((b) => (
                <button key={b} className={`brand-opt ${brand === b ? 'on' : ''}`} onClick={() => setBrand(b)} disabled={stage === 'uploading'}>
                  <BrandAvatar brand={b} size={30} />
                  <span><b>{BRANDS[b].name}</b><i>{BRANDS[b].handle}</i></span>
                </button>
              ))}
            </div>
            {!!BRANDS[brand]?.tracks?.length && (
              <>
                <label className="lbl">This video is the</label>
                <div className="seg" role="radiogroup">
                  {(['camera', 'screen'] as const).map((t) => (
                    <button key={t} role="radio" aria-checked={track === t} className={track === t ? 'on' : ''} onClick={() => setTrack(t)} disabled={stage === 'uploading'}>
                      {trackName(t)}
                    </button>
                  ))}
                </div>
                <label className="lbl">{`Attach the ${trackName(other).toLowerCase()} of the same session`}</label>
                <div className="pair-slot">
                  {second && secondUrl ? (
                    <>
                      <video src={secondUrl} className="pair-prev" playsInline muted preload="metadata" />
                      <span><b>{trackName(other)}</b><i>{second.name} · {(second.size / 1e6).toFixed(0)} MB</i></span>
                      <button className="link-danger inline" disabled={stage === 'uploading'} onClick={() => { setSecond(null); setSecondUrl(null); }}>Remove</button>
                    </>
                  ) : (
                    <label className="btn-secondary">
                      {`+ Add ${trackName(other).toLowerCase()}`}
                      <input type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setSecond(f); setSecondUrl(URL.createObjectURL(f)); } }} />
                    </label>
                  )}
                </div>
                <p className="muted tiny">{second ? 'Both go up together and are edited as ONE video (camera + screen, synced by the autopilot).' : 'Optional. Send both and they are edited as one video; a camera alone goes on after 30 min, or pairs with a screen recording sent within 6 h.'}</p>
              </>
            )}
            <p className="muted tiny">{file ? `${(file.size / 1e6).toFixed(0)} MB${dur ? ` · ${fmtDur(dur)}` : ''}` : ''} · The autopilot transcribes it, plans Shorts / long-form / carousels and sends them to Home for review.</p>
            {err && <p className="warn">{err}</p>}
            {stage === 'uploading' ? (
              <div className="up-prog">
                <div className="up-bar"><i style={{ width: `${pct}%` }} /></div>
                <div className="up-meta"><b>{pct}%</b><span>{rate}</span><button className="link-danger inline" onClick={() => { abort.current = true; }}>Cancel</button></div>
              </div>
            ) : (
              <div className="row2">
                <button className="btn-secondary" onClick={() => { setFile(null); setUrl(null); setDur(null); setSecond(null); setSecondUrl(null); void startCamera(facing); }}>Retake</button>
                <button className="btn-primary" disabled={!title.trim()} onClick={upload}>{second ? 'Send both to autopilot' : 'Send to autopilot'}</button>
              </div>
            )}
          </div>
        </div>
      )}

      {stage === 'done' && (
        <div className="rec-done">
          <m.div className="done-check" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>✓</m.div>
          <h2>In the workflow</h2>
          <p>&quot;{title}&quot; is uploaded. Next: the autopilot transcribes it, Claude plans the pieces, the GPU renders them, and they land in Home for your review. You&apos;ll see its progress under Create → In the workflow.</p>
          <div className="row2 wide">
            <button className="btn-secondary" onClick={() => { stopStream(); nav.replace({ kind: 'studio' }); }}>See progress</button>
            <button className="btn-primary" onClick={() => { setFile(null); setUrl(null); setSecond(null); setSecondUrl(null); setTitle(''); setPct(0); void startCamera(facing); notify('Ready for the next take'); }}>Record another</button>
          </div>
        </div>
      )}
    </div>
  );
}
