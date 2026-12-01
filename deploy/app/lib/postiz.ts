import { BRANDS, DEFAULT_BRAND } from '@/lib/brands';
import { openAsBlob } from 'node:fs';
import path from 'node:path';
import { BRAND_IDS, isBrand, type Brand } from './brands';

// Postiz Public API client, coded to https://docs.postiz.com/public-api/openapi.json.
// Base URL: POSTIZ_API_URL (self-hosted: https://post.<domain>/api/public/v1).
// Auth: header "Authorization: <POSTIZ_API_KEY>" (no Bearer).

export type Platform = 'youtube' | 'instagram' | 'tiktok';
export const PLATFORMS: Platform[] = ['youtube', 'instagram', 'tiktok'];

export interface Integration {
  id: string;
  name: string;
  identifier: string; // youtube | instagram | instagram-standalone | tiktok | ...
  picture?: string;
  disabled: boolean;
  profile?: string;
  customer?: { id: string; name: string } | null; // Postiz client group: "Dan" / "DepthMe"
  _ws?: string; // set by us: the brand whose own Postiz workspace (POSTIZ_API_KEY_<BRAND>) this channel came from
}
export interface MediaFile { id: string; name?: string; path: string; status?: 'ready' | 'processing' }
export interface Media { id: string; path: string; thumbnailTimestamp?: number }
export interface Tag { value: string; label: string }

export interface YouTubeSettings {
  __type: 'youtube';
  title: string; // 2-100 chars
  type: 'public' | 'private' | 'unlisted';
  selfDeclaredMadeForKids?: 'yes' | 'no';
  thumbnail?: Media;
  tags?: Tag[];
}
export interface InstagramSettings {
  __type: 'instagram' | 'instagram-standalone';
  post_type: 'post' | 'story'; // a single video with post_type "post" is published as a Reel
  is_trial_reel?: boolean;
  collaborators?: { label: string }[];
}
export type TikTokPrivacy = 'PUBLIC_TO_EVERYONE' | 'MUTUAL_FOLLOW_FRIENDS' | 'FOLLOWER_OF_CREATOR' | 'SELF_ONLY';
export interface TikTokSettings {
  __type: 'tiktok';
  title?: string; // max 90
  privacy_level: TikTokPrivacy;
  duet: boolean;
  stitch: boolean;
  comment: boolean;
  autoAddMusic: 'yes' | 'no';
  brand_content_toggle: boolean;
  brand_organic_toggle: boolean;
  video_made_with_ai?: boolean;
  content_posting_method: 'DIRECT_POST' | 'UPLOAD';
}
export interface PostItem {
  integration: { id: string };
  value: { content: string; image?: Media[] }[];
  group?: string;
  settings: YouTubeSettings | InstagramSettings | TikTokSettings;
}
export interface CreatePostRequest {
  type: 'draft' | 'schedule' | 'now';
  date: string; // UTC ISO
  shortLink: boolean;
  tags: Tag[];
  posts: PostItem[];
}
export type CreatePostResponse = { postId: string; integration: string }[];
export interface PostizPost {
  id: string;
  content?: string;
  publishDate?: string;
  releaseURL?: string;
  state: 'QUEUE' | 'PUBLISHED' | 'ERROR' | 'DRAFT';
  error?: string | null;
  integration?: { id: string; providerIdentifier?: string; name?: string };
}

export interface AnalyticsSeries { label: string; data: { total: string; date: string }[]; percentageChange?: number }

export class PostizError extends Error {
  constructor(message: string, public status: number, public retryAfterS?: number) {
    super(message);
  }
}

// Workspaces: one shared Postiz account (POSTIZ_API_KEY) plus optional per-brand accounts
// (POSTIZ_API_KEY_<BRAND>, e.g. POSTIZ_API_KEY_JAMES) so a brand can log in to its own Postiz.
const envKey = (b: string) => process.env[`POSTIZ_API_KEY_${b.toUpperCase().replace(/-/g, '_')}`] || '';
/** The Postiz API key a brand publishes with: its own workspace, else the shared one. */
export const keyFor = (brand?: string | null) => (brand && envKey(brand)) || process.env.POSTIZ_API_KEY || '';
/** A piece of `pieceBrand` may only publish to a channel of `channelBrand` when both use the same Postiz key. */
export const sameWorkspace = (pieceBrand: string, channelBrand: string) => keyFor(pieceBrand) === keyFor(channelBrand);
/** [ws brand | null (shared), key] for every distinct configured workspace. */
function workspaces(): [string | null, string][] {
  const out: [string | null, string][] = [];
  if (process.env.POSTIZ_API_KEY) out.push([null, process.env.POSTIZ_API_KEY]);
  for (const b of BRAND_IDS) {
    const k = envKey(b);
    if (k && !out.some(([, x]) => x === k)) out.push([b, k]);
  }
  return out;
}

export function postizConfigured(): boolean {
  return !!process.env.POSTIZ_API_URL && workspaces().length > 0;
}

function base(): string {
  const u = process.env.POSTIZ_API_URL;
  if (!u) throw new PostizError('POSTIZ_API_URL is not set', 0);
  return u.replace(/\/+$/, '');
}

async function call<T>(method: string, p: string, body?: unknown, timeoutMs = 60_000, key = process.env.POSTIZ_API_KEY || ''): Promise<T> {
  const headers: Record<string, string> = { Authorization: key };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res: Response;
  try {
    res = await fetch(base() + p, { method, headers, body: payload, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    throw new PostizError(`network: ${(e as Error).message}`, 0);
  }
  const text = await res.text();
  if (!res.ok) {
    const ra = Number(res.headers.get('retry-after')) || undefined;
    let msg = text.slice(0, 400);
    try {
      const j = JSON.parse(text);
      msg = typeof j.message === 'string' ? j.message : Array.isArray(j.message) ? j.message.join('; ') : msg;
    } catch {}
    throw new PostizError(`Postiz ${method} ${p} -> ${res.status}: ${msg}`, res.status, ra);
  }
  return (text ? JSON.parse(text) : null) as T;
}

function api(key?: string) {
  const k = key ?? (process.env.POSTIZ_API_KEY || '');
  return {
  integrations: () => call<Integration[]>('GET', '/integrations', undefined, 60_000, k),
  findSlot: (integrationId: string) => call<{ date: string }>('GET', `/find-slot/${encodeURIComponent(integrationId)}`, undefined, 60_000, k),
  /** POST /upload, multipart field "file". The file is streamed from disk, never held in memory. */
  async upload(file: string, contentType: string): Promise<MediaFile> {
    const blob = await openAsBlob(file, { type: contentType });
    const fd = new FormData();
    fd.append('file', blob, path.basename(file));
    return call<MediaFile>('POST', '/upload', fd, 30 * 60_000, k);
  },
  /** POST /upload-from-url: Postiz fetches a public HTTPS URL itself (we pass a fresh presigned R2 URL). */
  uploadFromUrl: (url: string) => call<MediaFile>('POST', '/upload-from-url', { url }, 30 * 60_000, k),
  analytics: (integrationId: string, days: number) =>
    call<AnalyticsSeries[]>('GET', `/analytics/${encodeURIComponent(integrationId)}?date=${days}`, undefined, 60_000, k),
  postAnalytics: (postId: string, days: number) =>
    call<AnalyticsSeries[]>('GET', `/analytics/post/${encodeURIComponent(postId)}?date=${days}`, undefined, 60_000, k),
  createPost: (body: CreatePostRequest) => call<CreatePostResponse>('POST', '/posts', body, 120_000, k),
  listPosts: (startDate: string, endDate: string) =>
    call<{ posts: PostizPost[] }>('GET', `/posts?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`, undefined, 60_000, k),
  };
}
/** The shared workspace (POSTIZ_API_KEY). */
export const postiz = api();
/** The workspace a brand publishes to (its own POSTIZ_API_KEY_<BRAND>, else the shared one). */
export const postizFor = (brand?: string | null) => api(keyFor(brand));
export type PostizApi = ReturnType<typeof api>;
/** One client per configured workspace (for reads that must see every brand's posts). */
export const workspaceApis = () => workspaces().map(([, k]) => api(k));

const PLATFORM_MATCH: Record<Platform, string[]> = {
  youtube: ['youtube'],
  instagram: ['instagram', 'instagram-standalone'],
  tiktok: ['tiktok'],
};

/** Which brand a Postiz channel belongs to: its Postiz customer name matched to brands.json postizCustomer, else the default brand. */
export function brandOf(i: Integration): Brand {
  if (i._ws) return i._ws; // a brand's own Postiz workspace: every channel in it is that brand's
  const c = (i.customer?.name || '').toLowerCase();
  // exact postizCustomer first, then any word of it ("James" or "Epale" -> James Epale)
  return BRAND_IDS.find((b) => BRANDS[b].postizCustomer.toLowerCase() === c)
    || (c && BRAND_IDS.find((b) => BRANDS[b].postizCustomer.toLowerCase().split(/\s+/).some((w) => c.includes(w))))
    || DEFAULT_BRAND;
}

export type ChannelMap = Record<Brand, Partial<Record<Platform, Integration>>>;

/** brand -> platform -> channel. Pins: POSTIZ_INTEGRATION_<BRAND>_<PLATFORM> (and the old POSTIZ_INTEGRATION_<PLATFORM> for Dan). */
export function channelsByBrand(list: Integration[]): ChannelMap {
  const out: ChannelMap = Object.fromEntries(BRAND_IDS.map((b) => [b, {}]));
  for (const b of BRAND_IDS) {
    for (const p of PLATFORMS) {
      const pin = process.env[`POSTIZ_INTEGRATION_${b.toUpperCase()}_${p.toUpperCase()}`] || (b === DEFAULT_BRAND ? process.env[`POSTIZ_INTEGRATION_${p.toUpperCase()}`] : undefined);
      const found = pin
        ? list.find((i) => i.id === pin)
        : list.find((i) => !i.disabled && PLATFORM_MATCH[p].includes(i.identifier) && brandOf(i) === b);
      if (found) out[b][p] = found;
    }
  }
  return out;
}

export const channelKey = (brand: Brand, platform: Platform) => `${brand}:${platform}`;
export function parseChannelKey(k: string): { brand: Brand; platform: Platform } | null {
  const [b, p] = k.split(':');
  if (!isBrand(b) || !(PLATFORMS as string[]).includes(p)) return null;
  return { brand: b, platform: p as Platform };
}

/** platform -> integration, first enabled one per platform; env POSTIZ_INTEGRATION_<PLATFORM> pins an id. */
export function pickIntegrations(list: Integration[]): Partial<Record<Platform, Integration>> {
  const out: Partial<Record<Platform, Integration>> = {};
  const match: Record<Platform, string[]> = {
    youtube: ['youtube'],
    instagram: ['instagram', 'instagram-standalone'],
    tiktok: ['tiktok'],
  };
  for (const p of PLATFORMS) {
    const pinned = process.env[`POSTIZ_INTEGRATION_${p.toUpperCase()}`];
    const found = pinned
      ? list.find((i) => i.id === pinned)
      : list.find((i) => !i.disabled && match[p].includes(i.identifier));
    if (found) out[p] = found;
  }
  return out;
}

const g = globalThis as unknown as { __danInteg?: { at: number; list: Integration[] } };
export async function cachedIntegrations(maxAgeMs = 10 * 60_000): Promise<Integration[]> {
  if (g.__danInteg && Date.now() - g.__danInteg.at < maxAgeMs) return g.__danInteg.list;
  const list: Integration[] = [];
  for (const [ws, key] of workspaces()) {
    for (const i of await api(key).integrations()) list.push(ws ? { ...i, _ws: ws } : i);
  }
  g.__danInteg = { at: Date.now(), list };
  return list;
}
