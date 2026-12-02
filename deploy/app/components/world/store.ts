'use client';
// Single source of live state for the Command Center (ported from business-world template/src/world/store.ts):
// every event from /api/events goes through applyEvent(), a pure reducer that returns the next state plus
// effects (packets to fly). React HUD subscribes with useWorld(selector); the 3D scene reads getState() and
// drains packets inside useFrame, so per-frame animation never re-renders React.
import { useRef, useSyncExternalStore } from 'react';
import type { Command } from '@/lib/command';
import { hopFor, type TimedEvent, type WorldEvent } from './spec';

export interface Packet { from: string; to: string; ok: boolean; born: number }
export interface WorldState {
  snap: Command | null;
  log: TimedEvent[]; // newest first, capped
  usdLive: number; // usage $ streamed since the last snapshot (meter moves between refetches)
  tokensLive: number;
  landmarkFx: Record<string, number>; // landmark id -> time of last pulse (ms)
  stationFx: Record<string, number>;
  unread: number; // bell: alerts + failures since the panel was last opened
  connected: boolean;
}

const LOG_CAP = 200;
let n = 1;
let state: WorldState = { snap: null, log: [], usdLive: 0, tokensLive: 0, landmarkFx: {}, stationFx: {}, unread: 0, connected: false };
const subs = new Set<() => void>();
/** Effects queue, drained by FlowLayer each frame. */
export const packets: Packet[] = [];

export function reduce(s: WorldState, e: WorldEvent, now: number): { next: WorldState; effects: Packet[] } {
  if (e.t === 'reconnect') return { next: s, effects: [] };
  const te = { ...e, n: n++, ts: now } as TimedEvent;
  const hop = hopFor(e);
  const effects = hop ? [{ ...hop, born: now }] : [];
  const next: WorldState = { ...s, log: [te, ...s.log].slice(0, LOG_CAP) };
  if (hop) {
    for (const end of [hop.from, hop.to]) {
      if (end.startsWith('landmark:')) next.landmarkFx = { ...next.landmarkFx, [end.slice(9)]: now };
      else next.stationFx = { ...next.stationFx, [end]: now };
    }
  }
  if (e.t === 'usage') { next.usdLive = s.usdLive + (Number(e.usd) || 0); next.tokensLive = s.tokensLive + (Number(e.tokens) || 0); }
  if ((e.t === 'job' && e.status === 'failed') || (e.t === 'piece' && e.status === 'qa_failed')) next.unread = s.unread + 1;
  return { next, effects };
}

const emit = () => subs.forEach((f) => f());
export function applyEvent(e: WorldEvent) {
  const { next, effects } = reduce(state, e, performance.now());
  state = next;
  if (effects.length) packets.push(...effects.slice(0, 4));
  if (packets.length > 400) packets.splice(0, packets.length - 400);
  emit();
}
export function setSnapshot(c: Command) {
  state = { ...state, snap: c, usdLive: 0, tokensLive: 0, unread: state.snap ? state.unread : c.alerts.length };
  emit();
}
export function setState(p: Partial<WorldState>) { state = { ...state, ...p }; emit(); }
export const getState = () => state;
export function subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }

/** Select a slice; re-renders only when it changes (shallow for objects). */
export function useWorld<T>(sel: (s: WorldState) => T): T {
  const last = useRef<{ s: WorldState; v: T } | null>(null);
  const get = () => {
    if (last.current?.s === state) return last.current.v;
    const v = sel(state);
    last.current = { s: state, v: last.current && Object.is(last.current.v, v) ? last.current.v : v };
    return last.current.v;
  };
  return useSyncExternalStore(subscribe, get, get);
}
