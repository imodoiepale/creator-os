'use client';
import { useSyncExternalStore } from 'react';
import type { Brand } from '@/lib/brands';

// The signed-in person (GET /api/me): brands, role per brand (owner / editor), name and picture. Fetched once
// per page load and shared by every component. Until it answers, the list is empty: nothing of anyone
// else's brand ever flashes on screen.
export interface Me { user: string | null; brands: Brand[]; roles: Record<string, ('owner' | 'editor')[]>; name: string | null; avatar: string | null }
const NONE: Me = { user: null, brands: [], roles: {}, name: null, avatar: null };
let me: Me = NONE;
let started = false;
const subs = new Set<() => void>();

function load() {
  if (started) return;
  started = true;
  fetch('/api/me', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : NONE))
    .then((j: Partial<Me>) => { me = { ...NONE, ...j, brands: j.brands || [] }; subs.forEach((f) => f()); })
    .catch(() => { started = false; });
}
/** Re-read /api/me (after changing your own picture). */
export const reloadMe = () => { started = false; load(); };

export function useMe(): Me {
  return useSyncExternalStore((f) => { subs.add(f); load(); return () => { subs.delete(f); }; }, () => me, () => NONE);
}
export const useMyBrands = (): Brand[] => useMe().brands;

/** Brands where the user holds `role` (narrowed to one brand when the account picker is on one). */
export function brandsWith(me: Me, role: 'owner' | 'editor', brand: string = 'all'): Brand[] {
  return me.brands.filter((b) => (brand === 'all' || b === brand) && (me.roles[b] || []).includes(role));
}
