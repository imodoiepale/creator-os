'use client';
import { useEffect, useState, type CSSProperties } from 'react';
import type { Factory as Data, Station, StationId } from '@/lib/reports';
import { dur } from './JobsView';

// Factory -> Live: the pipeline as an isometric conveyor (CSS 3D, no library). One machine per station, a belt to
// the next one, glowing tokens on the belt for the items waiting at that station. Phone: one column going down.
// Desktop (>= 1024 px, left-rail layout): two rows of five, snaking right then left (grid position from --c/--r).

type Where = 'drive' | 'cpu' | 'gpu' | 'claude' | 'you' | 'postiz' | 'live';
const META: Record<StationId, { label: string; where: string; w: Where; what: string }> = {
  inbox: { label: 'Drive inbox', where: 'Google Drive', w: 'drive', what: 'seen on Drive, downloading' },
  intake: { label: 'Intake · UGC refresh', where: 'VPS CPU', w: 'cpu', what: 'in R2, pairing or refreshing' },
  transcribe: { label: 'Transcribe', where: 'RunPod GPU', w: 'gpu', what: 'Whisper on the GPU worker' },
  plan: { label: 'Plan', where: 'Claude Opus 5.5', w: 'claude', what: 'cut list + re-edits' },
  render: { label: 'Render', where: 'RunPod GPU', w: 'gpu', what: 'edits, voice, captions' },
  qa: { label: 'QA', where: 'RunPod GPU', w: 'gpu', what: 'checks every finished file' },
  copy: { label: 'Copy', where: 'Opus + free model', w: 'claude', what: 'titles, captions, hashtags' },
  ready: { label: 'Ready', where: 'You · swipe', w: 'you', what: 'approve, bin or fix' },
  scheduled: { label: 'Scheduled', where: 'Postiz', w: 'postiz', what: 'approved and booked' },
  posted: { label: 'Posted', where: 'IG · TikTok · YouTube', w: 'live', what: 'live on the platforms' },
};
const ORDER: StationId[] = ['inbox', 'intake', 'transcribe', 'plan', 'render', 'qa', 'copy', 'ready', 'scheduled', 'posted'];

const ago = (iso: string | null, now: number) => (iso ? `${dur((now - new Date(iso).getTime()) / 1000)} ago` : '');

/** Desktop grid slot: 1-5 left to right on row 1, then 5-1 right to left on row 2 (a snake). */
function slot(i: number): { c: number; r: number; out: 'r' | 'l' | 'd' | null } {
  const r = i < 5 ? 1 : 2;
  const c = r === 1 ? i + 1 : 10 - i;
  const out = i === ORDER.length - 1 ? null : i === 4 ? 'd' : r === 1 ? 'r' : 'l';
  return { c, r, out };
}

/** The conveyor view of Factory -> Live. Data comes from CommandCenter (snapshot + /api/events), not its own poll. */
export function Factory({ data, onPick }: { data: Data; onPick: (d: string) => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(t); }, []);

  const by = Object.fromEntries(data.stations.map((s) => [s.id, s])) as Record<StationId, Station>;
  // inbox -> QA; Copy works on pieces that are already Ready, so counting it too would count them twice
  const inside = ORDER.slice(0, 6).reduce((a, id) => a + (by[id]?.count || 0), 0);
  const running = data.stations.reduce((a, s) => a + s.running, 0);
  const quiet = inside === 0;

  return (
    <div className="factory">
      <div className="fx-tiles">
        <div className="tile"><span className="tile-k">In the factory</span><span className="tile-v">{inside}</span><span className="tile-d">{running} being worked on</span></div>
        <div className="tile"><span className="tile-k">Waiting for you</span><span className="tile-v">{by.ready?.count ?? 0}</span><span className="tile-d">ready to swipe</span></div>
        <div className="tile"><span className="tile-k">GPU today</span><span className="tile-v">${data.gpu_today_usd.toFixed(2)}</span><span className="tile-d">RunPod, UTC day</span></div>
        <div className="tile"><span className="tile-k">Claude today</span><span className="tile-v">${data.claude_today_usd.toFixed(2)}</span><span className="tile-d">plans and re-edits</span></div>
      </div>

      <div className={`fx-floor ${quiet ? 'quiet' : ''}`} role="list" aria-label="Pipeline stations">
        {ORDER.map((id, i) => {
          const s = by[id] || { id, count: 0, running: 0, failed: 0, median_s: null, last_s: null, last_at: null };
          const m = META[id];
          const { c, r, out } = slot(i);
          const onClick = () => onPick(`station:${id}`);
          const tokens = Math.min(3, s.count);
          const body = (
            <>
              <div className="fx-machine" aria-hidden="true">
                <div className="fx-cube"><i className="t" /><i className="f" /><i className="s" /></div>
                <span className={`fx-n ${s.count ? 'on' : ''}`}>{s.count}</span>
                {s.failed > 0 && <span className="fx-bad">{s.failed}</span>}
              </div>
              <div className="fx-info">
                <b>{m.label}</b>
                <span className="fx-where">{m.where}</span>
                <span className="fx-now">
                  {s.count ? `${s.count} here${s.running ? ` · ${s.running} running` : ''}` : m.what}
                </span>
                <span className="fx-times">
                  {s.median_s != null ? <>median <b>{dur(s.median_s)}</b></> : 'no timings yet'}
                  {s.last_s != null && <> · last <b>{dur(s.last_s)}</b></>}
                  {s.last_at && <> · {ago(s.last_at, now)}</>}
                </span>
                {s.note && <span className="fx-note">{s.note}</span>}
                {s.failed > 0 && <span className="fx-fail">{s.failed} failed in the last 7 days</span>}
              </div>
            </>
          );
          return (
            <div
              key={id}
              role="listitem"
              className={`fx-st w-${m.w} ${s.running ? 'busy' : ''} ${s.count ? 'has' : ''} ${out ? `out-${out}` : 'end'}`}
              style={{ '--c': c, '--r': r } as CSSProperties}
              aria-label={`${m.label}, ${m.where}: ${s.count} items${s.median_s != null ? `, median ${dur(s.median_s)}` : ''}`}
            >
              <button className="fx-hit" onClick={onClick}>{body}</button>
              {out && (
                <div className={`fx-belt ${tokens ? 'flow' : ''}`} aria-hidden="true">
                  {Array.from({ length: tokens }, (_, k) => <i key={k} className="fx-tok" style={{ '--k': k } as CSSProperties} />)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {quiet && (
        <p className="note">
          The floor is quiet. Drop a video in a Drive inbox or record one in the app: it lands on the first belt within a minute,
          and every machine lights up as it passes through.
        </p>
      )}
      <ul className="fx-legend" aria-label="Where each step runs">
        <li className="w-drive">Google Drive</li><li className="w-cpu">VPS CPU</li><li className="w-gpu">RunPod GPU</li>
        <li className="w-claude">Claude</li><li className="w-you">You</li><li className="w-postiz">Postiz</li><li className="w-live">Live</li>
      </ul>
      <p className="jobs-foot">Live · moves on every status change · timings are medians of the last 30 days · tap a machine for its detail</p>
    </div>
  );
}
