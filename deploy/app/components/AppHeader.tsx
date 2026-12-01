'use client';
import { useMyBrands } from './me';
import { useRef, useState, type ReactNode } from 'react';
import { useNav } from './nav';
import { AnimatePresence } from 'motion/react';
import { BRANDS, type BrandFilter } from '@/lib/brands';
import { useReview } from './review';
import { Sheet } from './Sheets';
import { BrandAvatar } from './BrandAvatar';
import { IconCamera, IconCarousel, IconCheck, IconChevron, IconComment, IconPlus, IconUpload } from './Icons';

/** Top bar used by every tab: account switcher (Dan / DepthMe / All), Create, Hermes, Insights; optional large title. */
export function AppHeader({ title, sub, right }: { title?: string; sub?: ReactNode; right?: ReactNode }) {
  const { brand } = useReview();
  const nav = useNav();
  const [sheet, setSheet] = useState<'create' | null>(null);
  const label = brand === 'all' ? 'All accounts' : BRANDS[brand].name;
  return (
    <>
      <header className="appbar2">
        <button className="acct" onClick={() => nav.setAccounts(true)} aria-label="Switch account">
          <BrandAvatar brand={brand} size={30} ring />
          <b>{label}</b>
          <IconChevron dir="down" size={16} />
        </button>
        <div className="appbar2-r">
          {right}
          <button className="appbar-btn" aria-label="Create" onClick={() => setSheet('create')}><IconPlus /></button>
          <button className="appbar-btn" aria-label="Ask Hermes" onClick={() => nav.push({ kind: 'assistant' })}><IconComment /></button>
        </div>
      </header>
      {title ? (
        <div className="large-title">
          <h1>{title}</h1>
          {sub ? <div className="large-sub">{sub}</div> : null}
        </div>
      ) : null}
      <AnimatePresence>
        {sheet === 'create' && <CreateSheet key="c" onClose={() => setSheet(null)} />}
      </AnimatePresence>
    </>
  );
}

export function AccountSheet({ current, onPick, onClose }: { current: BrandFilter; onPick: (b: BrandFilter) => void; onClose: () => void }) {
  const mine = useMyBrands();
  const rows: { id: BrandFilter; name: string; sub: string }[] = [
    { id: 'all', name: 'All accounts', sub: 'Everything from every brand' },
    ...mine.map((b) => ({ id: b, name: BRANDS[b].name, sub: `${BRANDS[b].handle} · ${BRANDS[b].tagline}` })),
  ];
  return (
    <Sheet title="Accounts" onClose={onClose}>
      <div className="acct-list">
        {rows.map((r) => (
          <button key={r.id} className={`acct-row ${current === r.id ? 'on' : ''}`} onClick={() => onPick(r.id)}>
            <BrandAvatar brand={r.id} size={46} ring={r.id !== 'all'} />
            <span className="acct-txt"><b>{r.name}</b><span>{r.sub}</span></span>
            <span className="acct-check">{current === r.id ? <IconCheck size={22} /> : null}</span>
          </button>
        ))}
      </div>
      <p className="muted tiny pad0">Each brand posts to its own channels. In Postiz, put the DepthMe channels in a client group named &quot;DepthMe&quot; (Settings → Customers); everything else is Dan&apos;s.</p>
    </Sheet>
  );
}

// a picked library file is handed to /record through module state (Files can't go in a URL)
export const pending: { file: File | null } = { file: null };

function CreateSheet({ onClose }: { onClose: () => void }) {
  const nav = useNav();
  const input = useRef<HTMLInputElement>(null);
  return (
    <Sheet title="Create" onClose={onClose}>
      <div className="create-list">
        <button className="create-row" onClick={() => { onClose(); nav.push({ kind: 'studio' }); }}>
          <span className="create-ic"><IconCarousel size={26} /></span>
          <span className="acct-txt"><b>Carousel</b><span>Storyline, Claude or Hermes writes it, Storyblocks images</span></span>
          <IconChevron size={18} />
        </button>
        <button className="create-row" onClick={() => { onClose(); nav.push({ kind: 'record' }); }}>
          <span className="create-ic is-rec"><IconCamera size={26} /></span>
          <span className="acct-txt"><b>Record a video</b><span>Film right here; it goes straight into the autopilot</span></span>
          <IconChevron size={18} />
        </button>
        <button className="create-row" onClick={() => input.current?.click()}>
          <span className="create-ic"><IconUpload size={26} /></span>
          <span className="acct-txt"><b>Upload from library</b><span>A clip you already filmed (any length)</span></span>
          <IconChevron size={18} />
        </button>
        <input
          ref={input}
          type="file"
          accept="video/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            pending.file = f;
            onClose();
            nav.push({ kind: 'record', from: 'library' });
          }}
        />
      </div>
    </Sheet>
  );
}
