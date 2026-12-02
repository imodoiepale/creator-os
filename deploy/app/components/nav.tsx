'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

// One screen, no page loads: tabs stay mounted (instant switching, scroll kept) and sub-screens
// (Studio, editor, recorder, Hermes) slide in on top. The URL mirrors the state (?tab=..&s=..) with
// history.pushState so the phone's back gesture works and links can open a tab directly.

export const TABS = ['home', 'reels', 'youtube', 'queue', 'calendar', 'profile'] as const;
export type Tab = (typeof TABS)[number];
export type Screen =
  | { kind: 'studio' }
  | { kind: 'editor'; id: string }
  | { kind: 'record'; from?: 'library' }
  | { kind: 'assistant' }
  | { kind: 'rules' }
  | { kind: 'characters' }
  | { kind: 'team' }
  | { kind: 'inbox' };

interface Nav {
  tab: Tab;
  setTab: (t: Tab, opts?: { reelStart?: string; homeFilter?: string; insights?: boolean }) => void;
  stack: Screen[];
  push: (s: Screen) => void;
  pop: () => void;
  replace: (s: Screen) => void;
  reelStart: string | null;
  homeFilter: string | null;
  insightsAt: number; // bumped by setTab('profile', { insights: true }): Profile opens its Insights sub-tab
  accounts: boolean;
  setAccounts: (open: boolean) => void;
}
const NavCtx = createContext<Nav | null>(null);
export const useNav = () => useContext(NavCtx)!;

const isTab = (v: string | null): v is Tab => !!v && (TABS as readonly string[]).includes(v);

function encode(tab: Tab, stack: Screen[]): string {
  const q = new URLSearchParams({ tab });
  const top = stack[stack.length - 1];
  if (top) {
    q.set('s', top.kind);
    if (top.kind === 'editor') q.set('id', top.id);
  }
  return `/home?${q}`;
}
function decode(search: string): { tab: Tab; stack: Screen[] } {
  const q = new URLSearchParams(search);
  const tab = isTab(q.get('tab')) ? (q.get('tab') as Tab) : 'home';
  const s = q.get('s');
  const id = q.get('id');
  const stack: Screen[] =
    s === 'studio' ? [{ kind: 'studio' }]
      : s === 'editor' && id ? [{ kind: 'studio' }, { kind: 'editor', id }]
        : s === 'record' ? [{ kind: 'record' }]
          : s === 'assistant' ? [{ kind: 'assistant' }]
            : s === 'rules' ? [{ kind: 'rules' }]
            : s === 'team' ? [{ kind: 'team' }]
            : s === 'inbox' ? [{ kind: 'inbox' }]
            : s === 'characters' ? [{ kind: 'studio' }, { kind: 'characters' }]
            : [];
  return { tab, stack };
}

export function NavProvider({ initial, children }: { initial: string; children: ReactNode }) {
  const first = useMemo(() => decode(initial), [initial]);
  const [tab, setTabState] = useState<Tab>(first.tab);
  const [stack, setStack] = useState<Screen[]>(first.stack);
  const [reelStart, setReelStart] = useState<string | null>(new URLSearchParams(initial).get('start'));
  const [homeFilter, setHomeFilter] = useState<string | null>(new URLSearchParams(initial).get('f'));
  const [accounts, setAccounts] = useState(false);
  const [insightsAt, setInsightsAt] = useState(0);

  useEffect(() => {
    const onPop = () => {
      const d = decode(window.location.search);
      setTabState(d.tab);
      setStack(d.stack);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const setTab = useCallback((t: Tab, opts?: { reelStart?: string; homeFilter?: string; insights?: boolean }) => {
    if (opts?.insights) setInsightsAt(Date.now());
    if (opts?.reelStart) setReelStart(opts.reelStart);
    if (opts?.homeFilter) setHomeFilter(opts.homeFilter);
    setTabState(t);
    setStack([]);
    window.history.replaceState(null, '', encode(t, []));
  }, []);
  const push = useCallback((s: Screen) => {
    setStack((cur) => {
      const next = [...cur, s];
      window.history.pushState(null, '', encode(tab, next));
      return next;
    });
  }, [tab]);
  const pop = useCallback(() => {
    setStack((cur) => {
      const next = cur.slice(0, -1);
      window.history.replaceState(null, '', encode(tab, next));
      return next;
    });
  }, [tab]);
  const replace = useCallback((s: Screen) => {
    setStack((cur) => {
      const next = [...cur.slice(0, -1), s];
      window.history.replaceState(null, '', encode(tab, next));
      return next;
    });
  }, [tab]);

  return (
    <NavCtx.Provider value={{ tab, setTab, stack, push, pop, replace, reelStart, homeFilter, insightsAt, accounts, setAccounts }}>
      {children}
    </NavCtx.Provider>
  );
}
