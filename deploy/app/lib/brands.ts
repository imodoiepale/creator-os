// Brands come from deploy/brands.json (synced into deploy/app/brands.json by `npm run prebuild`, since the
// Docker build context is deploy/app). Every source and piece has a brand (schema.sql pieces.brand /
// sources.brand). Handles are display-only; posting goes to the Postiz channels mapped to the brand
// (lib/postiz.ts channelsByBrand, via postizCustomer).
// ponytail: brands are build-time config; adding one = edit deploy/brands.json + rebuild app. Upgrade path: brands table + /api/brands.
import config from '../brands.json';

export type Brand = string;
export type BrandFilter = Brand | 'all';
export type BrandPlatform = 'youtube' | 'instagram' | 'tiktok';

export interface BrandInfo {
  id: Brand;
  name: string;
  handle: string;
  initial: string;
  tagline: string;
  platforms: BrandPlatform[]; // channels this brand normally posts to
  postizCustomer: string; // Postiz customer (client group) name whose channels belong to this brand
  drafterNote?: string; // extra drafter system text; {handle} is replaced
  voice?: string; // who the brand is, for regenerated copy (lib/regen.ts)
  tracks?: ('camera' | 'screen')[]; // sources come as paired camera + screen recordings (watcher inboxes, Recorder, uploads)
  owners?: string[]; // APP_USERS names who see this brand in the app (lib/scope.ts); admins: APP_ADMINS
}

// NEXT_PUBLIC_* must be read literally to be inlined client-side.
const HANDLE_ENV: Record<string, string | undefined> = {
  dan: process.env.NEXT_PUBLIC_BRAND_DAN_HANDLE,
  depthme: process.env.NEXT_PUBLIC_BRAND_DEPTHME_HANDLE,
  james: process.env.NEXT_PUBLIC_BRAND_JAMES_HANDLE,
};

const list = (config as BrandInfo[]).map((b) => ({ ...b, handle: HANDLE_ENV[b.id] || b.handle }));
export const BRAND_IDS: Brand[] = list.map((b) => b.id);
export const BRANDS: Record<Brand, BrandInfo> = Object.fromEntries(list.map((b) => [b.id, b]));
export const DEFAULT_BRAND: Brand = BRAND_IDS[0];
/** Short display name ("Dan", "DepthMe", "James": first word of brands.json name) for labels and alerts. */
export const brandName = (b: string | null | undefined) => (BRANDS[b || DEFAULT_BRAND]?.name || b || '').split(' ')[0];

export const isBrand = (v: unknown): v is Brand => typeof v === 'string' && BRAND_IDS.includes(v);
export const brandParam = (v: string | null | undefined): Brand | null => (isBrand(v) ? v : null);
