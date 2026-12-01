'use client';
import { BRANDS } from '@/lib/brands';
import type { CapUse, DailySlate as Slate } from '@/lib/types';
import { BrandAvatar } from './BrandAvatar';
import { PlatformIcon } from './PlatformIcon';

const NAME = new Proxy({} as Record<string, string>, { get: (_, b: string) => BRANDS[b]?.name || b });
const tz12 = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'a' : 'p'}`;
};
const tzShort = (tz: string) => {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value || tz;
  } catch { return tz; }
};

/** "DepthMe · 3/10 approved for tomorrow": one dot per slot (open, ready to review, approved, scheduled, posted). */
export function DailySlates({ daily, caps, showCaps = false }: { daily?: Slate[]; caps?: CapUse[]; showCaps?: boolean }) {
  if (!daily?.length) return null;
  return (
    <div className="slates">
      {daily.map((d) => {
        const mine = (caps || []).filter((c) => c.brand === d.brand);
        const done = d.approved >= d.total;
        return (
          <div key={d.brand} className={`slate ${done ? 'done' : ''}`}>
            <div className="slate-top">
              <BrandAvatar brand={d.brand} size={22} />
              <b>{NAME[d.brand]}</b>
              <span className="slate-n"><em>{d.approved}</em>/{d.total} approved for tomorrow <small>· {tzShort(d.tz)}</small></span>
            </div>
            <div className="slate-dots" role="list" aria-label={`${NAME[d.brand]} slots for ${d.day}`}>
              {d.slots.map((s) => (
                <span key={s.slot} role="listitem" className={`sd st-${s.state} ${s.format === '4x5' ? 'car' : ''}`} title={`Slot ${s.slot} · ${s.time} · ${s.recipe} · ${s.state}`}>
                  <i>{s.slot}</i>
                  <small>{tz12(s.time)}</small>
                </span>
              ))}
            </div>
            {showCaps && mine.length > 0 && (
              <div className="slate-caps">
                <span className="cap-l">Daily caps</span>
                {mine.map((c) => (
                  <span key={c.platform} className={`cap ${c.today >= c.per_day ? 'full' : ''}`} title={`today ${c.today}/${c.per_day}, tomorrow ${c.tomorrow}/${c.per_day}`}>
                    <PlatformIcon p={c.platform} size={14} /> {c.today}/{c.per_day}
                    <small>tmrw {c.tomorrow}/{c.per_day}</small>
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
