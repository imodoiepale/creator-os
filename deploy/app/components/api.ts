'use client';
import { BRANDS, DEFAULT_BRAND } from '@/lib/brands';
import type { ApproveBody, Piece, Stats, UndoToken } from '@/lib/types';
import type { BrandFilter } from '@/lib/brands';

async function j<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  if (res.status === 401) {
    window.location.href = '/login';
    throw new Error('signed out');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data as T;
}

const act = (id: string, body: object) => j<{ ok: true; undo?: UndoToken }>(`/api/pieces/${id}`, { method: 'POST', body: JSON.stringify(body) });

export const api = {
  feed: (format: '9x16' | '16x9' | '4x5' | null, source: string | null, brand: BrandFilter = 'all') =>
    j<{ pieces: Piece[] }>(`/api/pieces?${new URLSearchParams({ ...(format ? { format } : {}), ...(source ? { source } : {}), ...(brand !== 'all' ? { brand } : {}) })}`),
  get: j,
  send: <T,>(url: string, method: string, body?: object) => j<T>(url, { method, body: body ? JSON.stringify(body) : undefined }),
  queue: (brand: BrandFilter = 'all') => j<{ pieces: Piece[]; attention: (Piece & { qa_issues: string[]; attempts: number })[]; rate: { wait_s: number; used: number; limit: number }; postiz: boolean }>(`/api/queue${brand !== 'all' ? `?brand=${brand}` : ''}`),
  stats: (brand: BrandFilter = 'all') => j<Stats>(`/api/stats${brand !== 'all' ? `?brand=${brand}` : ''}`),
  integrations: () => j<{ ok: boolean; error?: string; brands: Record<string, Record<string, { name: string; picture?: string; identifier: string }>>; tiktok?: { locked_privacy: string | null; method: string } }>('/api/integrations'),
  approve: (id: string, b: ApproveBody) => act(id, { action: 'approve', ...b }),
  reject: (id: string, reason: string) => act(id, { action: 'reject', reason }),
  fix: (id: string, note: string) => act(id, { action: 'fix', note }),
  undo: (t: UndoToken) => act(t.piece_id, { action: 'undo', token: t }),
  retry: (id: string) => act(id, { action: 'retry' }),
};

export function defaultPlatforms(p: Piece): ApproveBody['platforms'] {
  // the planner's choice first (DepthMe slots name their platforms); carousels never go to YouTube
  const own = (p.platforms || []).filter((x) => ['youtube', 'instagram', 'tiktok'].includes(x) && !(p.format === '4x5' && x === 'youtube'));
  if (own.length) return own as ApproveBody['platforms'];
  if (p.format === '4x5') return ['instagram', 'tiktok'];
  if (p.format === '16x9') return ['youtube'];
  return [...(BRANDS[p.brand] || BRANDS[DEFAULT_BRAND]).platforms] as ApproveBody['platforms'];
}

/** Default channels: the piece's own brand on its default platforms ("<brand>:<platform>"). */
export const defaultChannels = (p: Piece) => defaultPlatforms(p).map((pl) => `${p.brand || DEFAULT_BRAND}:${pl}`);
export const withBrand = (url: string, brand: BrandFilter) => (brand === 'all' ? url : `${url}${url.includes('?') ? '&' : '?'}brand=${brand}`);

export function timeAgo(iso: string): string {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function compact(n: number): string {
  if (!Number.isFinite(n)) return '–';
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e4) return `${Math.round(n / 1e3)}K`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

export function fmtDur(s: number | null | undefined): string {
  if (!s && s !== 0) return '';
  const t = Math.round(s);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export function fmtWhen(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const tomorrow = new Date(today.getTime() + 86400_000).toDateString() === d.toDateString();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return `today ${time}`;
  if (tomorrow) return `tomorrow ${time}`;
  return `${d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })} ${time}`;
}
