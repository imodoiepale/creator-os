'use client';
import { BRANDS, DEFAULT_BRAND } from '@/lib/brands';
import { useCallback, useEffect, useState } from 'react';
import type { Piece } from '@/lib/types';
import { api, fmtWhen } from './api';
import { useReview } from './review';
import { useNav } from './nav';
import { PlatformIcon } from './PlatformIcon';
import { BrandAvatar } from './BrandAvatar';
import { DailySlates } from './DailySlate';

const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const PL: Record<string, string> = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok' };

/** Approved -> scheduled -> posted, with Postiz state per channel, errors and Retry. */
export function QueueView({ onChanged }: { onChanged: () => void }) {
  const { brand, stats } = useReview();
  const nav = useNav();
  const [data, setData] = useState<Awaited<ReturnType<typeof api.queue>> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => {
    api.queue(brand).then((d) => { setData(d); setErr(null); }).catch((e) => setErr(e.message));
  }, [brand]);
  useEffect(() => {
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);

  if (err) return <div className="empty">Could not load the queue: {err}</div>;
  if (!data) return <div className="empty">Loading…</div>;

  const { rate } = data;
  return (
    <div className="queue">
      <div className="rate">
        {!data.postiz && <p className="warn">Postiz is not configured (POSTIZ_API_URL / POSTIZ_API_KEY). Approvals wait here.</p>}
        <p>
          <b>{rate.used}/{rate.limit}</b> Postiz posts used this hour
          {rate.wait_s > 0 ? <> · next send in {Math.ceil(rate.wait_s / 60)} min</> : <> · ready to send</>}
        </p>
      </div>
      <DailySlates daily={stats?.daily} caps={stats?.caps} showCaps />
      {data.attention.length > 0 && (
        <>
          <h3 className="sec-h flush">Needs attention ({data.attention.length})</h3>
          {data.attention.map((p) => (
            <div key={p.id} className="q-card">
              <div className={`q-thumb ${p.format === '16x9' ? 'h' : 'v'}`}>{p.thumb_url && <img src={p.thumb_url} alt="" />}</div>
              <div className="q-body">
                <span className="status bad">{p.status === 'qa_failed' ? 'QA failed' : 'Render error'}</span>
                <h4>{(p.title || p.hook || 'Untitled').replace(/\*/g, '')}</h4>
                <p className="q-sub">{p.source_title} · {p.format === '4x5' ? 'Carousel' : p.format === '9x16' ? 'Short' : 'Long-form'}{p.format !== '4x5' ? ` · attempt ${p.attempts}/2, the autopilot re-edits it` : ''}</p>
                {p.qa_issues.slice(0, 4).map((i) => <p key={i} className="q-err">{i}</p>)}
                {p.format === '4x5' && <button className="btn-secondary sm" onClick={() => nav.push({ kind: 'editor', id: p.id })}>Fix in Studio</button>}
              </div>
            </div>
          ))}
          <h3 className="sec-h flush">Publishing</h3>
        </>
      )}
      {data.pieces.length === 0 && <div className="empty">Nothing approved yet. Swipe right on something you love.</div>}
      {data.pieces.map((p) => (
        <QueueCard key={p.id} p={p} onRetry={async () => { await api.retry(p.id); load(); onChanged(); }} />
      ))}
    </div>
  );
}

function QueueCard({ p, onRetry }: { p: Piece; onRetry: () => Promise<void> }) {
  const pub = p.publish;
  let label = '';
  let cls = '';
  if (p.status === 'approved') {
    if (pub?.status === 'failed') { label = 'Failed'; cls = 'bad'; }
    else if (pub?.status === 'running') { label = 'Sending to Postiz…'; cls = 'busy'; }
    else if (pub?.next_try_at) { label = `Retrying ${fmtWhen(pub.next_try_at)}`; cls = 'busy'; }
    else if (p.scheduled_at && new Date(p.scheduled_at).getTime() > Date.now() + 120_000) { label = `Goes out ${fmtWhen(p.scheduled_at)}`; cls = 'wait'; }
    else { label = pub?.when === 'now' ? 'Waiting to post now' : 'Waiting for next slot'; cls = 'wait'; }
  } else if (p.status === 'scheduled') {
    const anyErr = Object.values(p.postiz_post_ids || {}).some((r) => r.state === 'ERROR');
    label = anyErr ? 'Platform error' : `Scheduled ${fmtWhen(p.scheduled_at)}`;
    cls = anyErr ? 'bad' : 'sched';
  } else if (p.status === 'posted') { label = 'Posted'; cls = 'ok'; }

  return (
    <div className="q-card">
      <div className={`q-thumb ${p.format === '16x9' ? 'h' : 'v'}`}>{p.thumb_url && <img src={p.thumb_url} alt="" />}</div>
      <div className="q-body">
        <span className={`status ${cls}`}>{label}</span>
        <h4>{(p.title || p.hook || 'Untitled').replace(/\*/g, '')}</h4>
        <p className="q-sub"><BrandAvatar brand={p.brand} size={16} /> {p.source_title} · {p.format === '9x16' ? 'Short' : p.format === '4x5' ? 'Carousel' : 'Long-form'}{p.slot != null ? <> · <span className="slot-chip">Slot {p.slot}</span></> : null}</p>
        {pub?.rolled && p.status !== 'posted' && <p className="q-roll">⤳ {pub.rolled.reason}: moved from {dayLabel(pub.rolled.from)} to {dayLabel(pub.rolled.to)}</p>}
        <div className="q-plats">
          {(p.postiz_post_ids && Object.keys(p.postiz_post_ids).length ? Object.keys(p.postiz_post_ids) : (p.platforms || [])).map((pl) => {
            const ref = p.postiz_post_ids?.[pl];
            const st = ref?.state || (p.status === 'approved' ? 'waiting' : 'QUEUE');
            return (
              <span key={pl} className={`q-plat st-${st}`}>
                <PlatformIcon p={ref?.platform || pl.split(':').pop()!} size={16} />{(() => { const b = ref?.brand || pl.split(':')[0]; return b !== DEFAULT_BRAND && BRANDS[b] ? <em className="dm-tag">{BRANDS[b].initial.toUpperCase()}</em> : null; })()} {st === 'PUBLISHED' && ref?.releaseURL ? <a href={ref.releaseURL} target="_blank" rel="noreferrer">live ↗</a> : st.toLowerCase()}
              </span>
            );
          })}
        </div>
        {pub?.error && p.status === 'approved' && <p className="q-err">{pub.error}</p>}
        {Object.entries(p.postiz_post_ids || {}).filter(([, r]) => r.error).map(([pl, r]) => (
          <p key={pl} className="q-err">{PL[r.platform || pl.split(':').pop()!]}: {r.error}</p>
        ))}
        {p.status === 'approved' && pub?.status === 'failed' && (
          <button className="btn-secondary" onClick={() => void onRetry()}>↻ Retry</button>
        )}
      </div>
    </div>
  );
}
