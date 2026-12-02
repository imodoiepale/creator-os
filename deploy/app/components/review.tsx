'use client';
import { BRANDS, DEFAULT_BRAND, isBrand } from '@/lib/brands';
import { useMyBrands } from './me';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, m } from 'motion/react';
import type { ApproveBody, Piece, Stats, UndoToken } from '@/lib/types';
import { api, defaultChannels, defaultPlatforms, fmtWhen } from './api';
import type { BrandFilter } from '@/lib/brands';
export { defaultPlatforms };
import { ApproveSheet, FixSheet, RejectSheet } from './Sheets';

// Shared review state: counters, the approve / reject / fix sheets, quick approve (double-tap) and Undo.
// A feed calls review.open(kind, piece, hooks); hooks.removed() drops the card, hooks.restored() puts it back.

export type Kind = 'approve' | 'reject' | 'fix';
export interface Hooks { removed: () => void; restored: (p: Piece) => void }
type Toast = { msg: string; token?: UndoToken; piece?: Piece; hooks?: Hooks; until: number; error?: boolean; onUndo?: () => Promise<void> } | null;

interface Ctx {
  brand: BrandFilter;
  setBrand: (b: BrandFilter) => void;
  stats: Stats | null;
  refreshStats: () => void;
  open: (kind: Kind, piece: Piece, hooks: Hooks, preset?: Partial<ApproveBody>) => void;
  quickApprove: (piece: Piece, hooks: Hooks) => Promise<void>;
  notify: (msg: string, error?: boolean) => void;
  /** a toast with UNDO for any change (5 s), e.g. a regenerated caption */
  undoable: (msg: string, onUndo: () => Promise<void>) => void;
}
const ReviewCtx = createContext<Ctx | null>(null);
export const useReview = () => useContext(ReviewCtx)!;

const UNDO_MS = 5000;
const PL: Record<string, string> = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok' };
const chLabel = (keys: string[]) => {
  const brands = new Set(keys.map((k) => k.split(':')[0]));
  return keys.map((k) => { const [b, p] = k.split(':'); return `${brands.size > 1 ? `${BRANDS[b]?.name.split(' ')[0] || b} ` : ''}${PL[p] || p}`; }).join(', ') || 'nothing';
};


export function ReviewProvider({ children }: { children: ReactNode }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [brand, setBrandState] = useState<BrandFilter>('all');
  useEffect(() => {
    try {
      const b = localStorage.getItem('dan.brand');
      if (b && (isBrand(b) || b === 'all')) setBrandState(b);
    } catch {}
  }, []);
  const mine = useMyBrands();
  useEffect(() => { if (mine.length && brand !== 'all' && !mine.includes(brand)) setBrandState('all'); }, [mine, brand]);
  const setBrand = useCallback((b: BrandFilter) => {
    setBrandState(b);
    try { localStorage.setItem('dan.brand', b); } catch {}
  }, []);
  const [sheet, setSheet] = useState<{ kind: Kind; piece: Piece; hooks: Hooks; preset?: Partial<ApproveBody> } | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshStats = useCallback(() => {
    api.stats(brand).then(setStats).catch(() => {});
  }, [brand]);
  useEffect(() => {
    refreshStats();
    const v = () => document.visibilityState === 'visible' && refreshStats();
    document.addEventListener('visibilitychange', v);
    return () => document.removeEventListener('visibilitychange', v);
  }, [refreshStats]);

  const show = useCallback((t: Toast) => {
    if (timer.current) clearTimeout(timer.current);
    setToast(t);
    if (t) timer.current = setTimeout(() => setToast(null), Math.max(0, t.until - Date.now()));
  }, []);
  const notify = useCallback((msg: string, error = false) => show({ msg, error, until: Date.now() + 3500 }), [show]);
  const undoable = useCallback((msg: string, onUndo: () => Promise<void>) => show({ msg, onUndo, until: Date.now() + UNDO_MS }), [show]);

  const commit = useCallback(
    async (piece: Piece, hooks: Hooks, msg: string, call: () => Promise<{ undo?: UndoToken }>) => {
      setSheet(null);
      hooks.removed();
      try {
        const r = await call();
        // slot pieces and daily caps: say when it really goes out
        const at = r.undo?.scheduled_at;
        if (at && new Date(at).getTime() > Date.now() + 120_000) {
          msg = `${msg.replace(/ · (next slot|now)$/, '')} · ${fmtWhen(at)}${r.undo?.rolled ? ` (${r.undo.rolled.reason})` : ''}`;
        }
        show({ msg, token: r.undo, piece, hooks, until: Date.now() + UNDO_MS });
        refreshStats();
      } catch (e) {
        hooks.restored(piece);
        show({ msg: (e as Error).message, error: true, until: Date.now() + 4000 });
      }
    },
    [refreshStats, show],
  );

  const quickApprove = useCallback(
    async (piece: Piece, hooks: Hooks) => {
      const b: ApproveBody = {
        platforms: defaultPlatforms(piece), channels: defaultChannels(piece), when: 'slot', title: (piece.title || piece.hook || '').slice(0, 100),
        caption: piece.caption || '', hashtags: piece.hashtags, youtube_visibility: 'public', tiktok_privacy: 'PUBLIC_TO_EVERYONE',
      };
      if (b.platforms.includes('youtube') && b.title.trim().length < 2) return setSheet({ kind: 'approve', piece, hooks });
      await commit(piece, hooks, `Approved → ${b.platforms.map((p) => PL[p]).join(', ')}${piece.brand !== DEFAULT_BRAND ? ` (${BRANDS[piece.brand]?.name || piece.brand})` : ''} · next slot`, () => api.approve(piece.id, b));
    },
    [commit],
  );

  const undo = async () => {
    const t = toast;
    if (t?.onUndo) {
      show(null);
      try { await t.onUndo(); } catch (e) { show({ msg: `Undo failed: ${(e as Error).message}`, error: true, until: Date.now() + 4000 }); }
      return;
    }
    if (!t?.token || !t.piece || !t.hooks) return;
    show(null);
    try {
      await api.undo(t.token);
      t.hooks.restored({ ...t.piece, ...t.token.snapshot, hashtags: t.token.snapshot.hashtags || [] });
      refreshStats();
    } catch (e) {
      show({ msg: `Undo failed: ${(e as Error).message}`, error: true, until: Date.now() + 4000 });
    }
  };

  const open: Ctx['open'] = (kind, piece, hooks, preset) => setSheet({ kind, piece, hooks, preset });

  return (
    <ReviewCtx.Provider value={{ brand, setBrand, stats, refreshStats, open, quickApprove, notify, undoable }}>
      {children}
      <AnimatePresence>
        {sheet?.kind === 'approve' && (
          <ApproveSheet
            key="a"
            piece={sheet.piece}
            preset={sheet.preset}
            onClose={() => setSheet(null)}
            onSubmit={(b) => commit(sheet.piece, sheet.hooks, `Approved → ${chLabel(b.channels || [])} · ${b.when === 'now' ? 'now' : 'next slot'}`, () => api.approve(sheet.piece.id, b))}
          />
        )}
        {sheet?.kind === 'reject' && (
          <RejectSheet key="r" onClose={() => setSheet(null)} onSubmit={(r) => commit(sheet.piece, sheet.hooks, `Rejected · ${r}`, () => api.reject(sheet.piece.id, r))} />
        )}
        {sheet?.kind === 'fix' && (
          <FixSheet key="f" onClose={() => setSheet(null)} onSubmit={(n) => commit(sheet.piece, sheet.hooks, 'Sent back with a fix note', () => api.fix(sheet.piece.id, n))} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {toast && (
          <m.div
            key={toast.msg + toast.until}
            className={`toast ${toast.error ? 'err' : ''}`}
            role="status"
            initial={{ y: 24, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          >
            <span className="toast-msg">{toast.msg}</span>
            {(toast.token || toast.onUndo) && <button className="undo" onClick={undo}>UNDO</button>}
            {(toast.token || toast.onUndo) && <span className="toast-timer" style={{ animationDuration: `${Math.max(0, toast.until - Date.now())}ms` }} />}
          </m.div>
        )}
      </AnimatePresence>
    </ReviewCtx.Provider>
  );
}
