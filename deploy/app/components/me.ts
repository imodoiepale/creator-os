'use client';
import { useSyncExternalStore } from 'react';
import type { Brand } from '@/lib/brands';

// The signed-in person's brands (GET /api/me), fetched once per page load and shared by every component.
// Until it answers, the list is empty: nothing of anyone else's brand ever flashes on screen.
let mine: Brand[] = [];
let started = false;
const subs = new Set<() => void>();

function load() {
  if (started) return;
  started = true;
  fetch('/api/me', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : { brands: [] }))
    .then((j: { brands?: Brand[] }) => { mine = j.brands || []; subs.forEach((f) => f()); })
    .catch(() => { started = false; });
}

const EMPTY: Brand[] = [];
export function useMyBrands(): Brand[] {
  return useSyncExternalStore(
    (f) => { subs.add(f); load(); return () => { subs.delete(f); }; },
    () => mine,
    () => EMPTY,
  );
}
