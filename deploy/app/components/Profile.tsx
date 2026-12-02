'use client';
import { useEffect, useState } from 'react';
import { InstallApp } from './InstallApp';
import type { Piece } from '@/lib/types';
import { BRANDS } from '@/lib/brands';
import { api, compact, withBrand } from './api';
import { useReview } from './review';
import { useNav } from './nav';
import { Insights } from './Insights';
import { BrandAvatar } from './BrandAvatar';
import { PushToggle } from './PushToggle';
import { brandsWith, useMe } from './me';
import { UserAvatar } from './UserAvatar';
import { IconCarousel, IconChart, IconChevron, IconGrid, IconReels } from './Icons';

type Sub = 'grid' | 'insights';

/** Profile tab: the account (tap the name or double-tap the tab icon to switch), counters, Grid and Insights. */
export function Profile() {
  const nav = useNav();
  const { stats, brand } = useReview();
  const b = brand === 'all' ? null : BRANDS[brand];
  const me = useMe();
  const editorOf = brandsWith(me, 'editor', brand);
  const ownerOf = brandsWith(me, 'owner', brand);
  const [sub, setSub] = useState<Sub>('grid');
  const [grid, setGrid] = useState<Piece[] | null>(null);
  const [followers, setFollowers] = useState<number | null>(null);
  useEffect(() => { if (nav.insightsAt) setSub('insights'); }, [nav.insightsAt]); // Factory -> Reports link

  useEffect(() => {
    setGrid(null);
    api.queue(brand).then((r) => setGrid(r.pieces)).catch(() => setGrid([]));
    api.get<{ followers: { now: number }[] }>(withBrand('/api/insights?days=30', brand)).then((r) => setFollowers(r.followers.reduce((a, f) => a + (f.now || 0), 0))).catch(() => {});
  }, [brand]);
  const signOut = async () => {
    await fetch('/api/logout', { method: 'POST' });
    window.location.href = '/login';
  };

  return (
    <div className="page profile">
      <header className="appbar2">
        <button className="acct" onClick={() => nav.setAccounts(true)} aria-label="Switch account">
          <b>{b ? b.handle.replace('@', '') : 'all accounts'}</b>
          <IconChevron dir="down" size={16} />
        </button>
        <div className="appbar2-r">
          {me.user && <span className="me-chip"><UserAvatar name={me.name || me.user} src={me.avatar} size={26} /><span>{me.name || me.user}<i>{[ownerOf.length && 'owner', editorOf.length && 'editor'].filter(Boolean).join(' + ') || 'member'}</i></span></span>}
          <button className="appbar-btn txt" onClick={signOut}>Sign out</button>
        </div>
      </header>

      <section className="prof-head">
        <button className="prof-av-wrap" onClick={() => nav.setAccounts(true)} aria-label="Switch account">
          <BrandAvatar brand={brand} size={86} ring={brand !== 'all'} />
        </button>
        <div className="prof-stats">
          <div><b>{stats ? compact(stats.posted) : '–'}</b><span>posts</span></div>
          <div><b>{followers === null ? '–' : compact(followers)}</b><span>followers</span></div>
          <div><b>{stats ? compact(stats.approved + stats.scheduled) : '–'}</b><span>queued</span></div>
        </div>
      </section>
      <div className="prof-bio">
        <b>{b ? b.name : 'Dan Mejia + DepthMe'}</b>
        <span className="muted">{b ? b.tagline : 'Both brands together'}</span>
        <span>{stats && ownerOf.length ? `${stats.ready} waiting for your review` : ''}</span>
      </div>
      <div className="prof-btns">
        <button className="prof-btn" onClick={() => nav.setAccounts(true)}>Switch account</button>
        <button className="prof-btn" onClick={() => nav.setTab('queue')}>Factory{stats && stats.failed + stats.qa_failed ? ` · ${stats.failed + stats.qa_failed} need attention` : ''}</button>
        <button className="prof-btn" onClick={() => nav.push({ kind: 'rules' })}>Rules</button>
        <button className="prof-btn" onClick={() => nav.push({ kind: 'team' })}>Team</button>
        {editorOf.length > 0 && <button className="prof-btn primary" onClick={() => nav.push({ kind: 'inbox' })}>Editor inbox</button>}
        <InstallApp />
      </div>

      <div className="prof-push"><PushToggle /></div>

      <div className="prof-tabs two" role="tablist">
        <button role="tab" aria-selected={sub === 'grid'} className={sub === 'grid' ? 'on' : ''} onClick={() => setSub('grid')} aria-label="Grid"><IconGrid size={24} /></button>
        <button role="tab" aria-selected={sub === 'insights'} className={sub === 'insights' ? 'on' : ''} onClick={() => setSub('insights')} aria-label="Insights"><IconChart size={24} /></button>
      </div>

      {sub === 'grid' && (
        !grid ? <p className="muted pad">Loading…</p> : grid.length === 0 ? <p className="muted pad">Nothing approved yet. Double-tap something in Home.</p> : (
          <div className="pgrid">
            {grid.map((p) => (
              <button key={p.id} className="pg-cell" onClick={() => nav.setTab('queue')} aria-label={p.title || p.hook || 'post'}>
                {p.thumb_url ? <img src={p.thumb_url} alt="" /> : null}
                <span className="pg-ic">{p.format === '4x5' ? <IconCarousel size={18} /> : p.format === '9x16' ? <IconReels size={18} /> : null}</span>
                <span className={`pg-st ${p.status}`}>{p.status === 'posted' ? 'Live' : p.status === 'scheduled' ? 'Scheduled' : 'Queued'}</span>
              </button>
            ))}
          </div>
        )
      )}
      {sub === 'insights' && <Insights key={brand} />}
    </div>
  );
}
