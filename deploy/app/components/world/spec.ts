// WorldSpec for Creator OS, generated from live data (never hand-written). Ported in shape from
// imodoiepale/business-world template/src/world/spec.ts (districts, landmarks, departments, customFlows,
// WorldEvent), cut down to what the factory needs. districts = brands; landmarks = the outside services;
// departments = pipeline stations; customFlows = every pipeline hop, `fail` = that hop's failure share.
import type { StationId } from '@/lib/reports';
import type { Command } from '@/lib/command';

export type Where = 'drive' | 'cpu' | 'gpu' | 'claude' | 'you' | 'postiz' | 'live';
export interface District { id: string; name: string; color: string; pieces: number }
export interface Landmark { id: string; name: string; label: string; kind: 'storage' | 'gpu' | 'model' | 'voice' | 'publish' | 'platform' | 'chat' | 'farm'; dim?: boolean }
export interface Department { id: StationId; name: string; where: Where; count: number; running: number; failed: number }
export interface CustomFlow {
  id: string; label: string; from: string; to: string; color: string;
  rate: number; // ambient packets per second (0 when idle)
  stages?: string[];
  fail?: { rate: number; message: string };
}
export interface WorldSpec { name: string; districts: District[]; landmarks: Landmark[]; departments: Department[]; customFlows: CustomFlow[] }

/** Live event contract: what /api/events streams (lib/events.ts CreatorEvent) plus a sim time. */
export type WorldEvent = import('@/lib/events').CreatorEvent;
export type TimedEvent = WorldEvent & { n: number; ts: number };

export const STATIONS: { id: StationId; name: string; where: Where }[] = [
  { id: 'inbox', name: 'Drive inbox', where: 'drive' },
  { id: 'intake', name: 'Intake', where: 'cpu' },
  { id: 'transcribe', name: 'Transcribe', where: 'gpu' },
  { id: 'plan', name: 'Plan', where: 'claude' },
  { id: 'render', name: 'Render', where: 'gpu' },
  { id: 'qa', name: 'QA', where: 'gpu' },
  { id: 'copy', name: 'Copy', where: 'claude' },
  { id: 'ready', name: 'Ready', where: 'you' },
  { id: 'scheduled', name: 'Scheduled', where: 'postiz' },
  { id: 'posted', name: 'Posted', where: 'live' },
];
// Stations still to come (empty until their phase lands): shown dim so the floor plan is complete.
export const FUTURE: { id: string; name: string }[] = [
  { id: 'format', name: 'Format match' }, { id: 'character', name: 'Character UGC' }, { id: 'lora', name: 'LoRA train' },
  { id: 'wa-status', name: 'WhatsApp Status' }, { id: 'farm', name: 'Phone farm' },
];

export const WHERE_COLOR: Record<Where, string> = {
  drive: '#4f9cf7', cpu: '#9aa4b2', gpu: '#8b5cf6', claude: '#e0895a', you: '#f2c94c', postiz: '#2dd4bf', live: '#ef4f6e',
};
const BRAND_COLORS = ['#f2c94c', '#2dd4bf', '#ef4f6e', '#4f9cf7', '#a3e635', '#c084fc'];

export const LANDMARKS: Landmark[] = [
  { id: 'drive', name: 'Google Drive', label: 'Drive', kind: 'storage' },
  { id: 'runpod', name: 'RunPod GPU', label: 'RunPod', kind: 'gpu' },
  { id: 'claude', name: 'Claude Opus 5.5', label: 'Claude', kind: 'model' },
  { id: 'openrouter', name: 'Free model (OpenRouter)', label: 'Free model', kind: 'model' },
  { id: 'hermes', name: 'Hermes agent', label: 'Hermes', kind: 'chat' },
  { id: 'fish', name: 'Fish / ElevenLabs voice', label: 'Voice', kind: 'voice' },
  { id: 'postiz', name: 'Postiz', label: 'Postiz', kind: 'publish' },
  { id: 'instagram', name: 'Instagram', label: 'IG', kind: 'platform' },
  { id: 'tiktok', name: 'TikTok', label: 'TikTok', kind: 'platform' },
  { id: 'youtube', name: 'YouTube', label: 'YouTube', kind: 'platform' },
  { id: 'whatsapp', name: 'WhatsApp', label: 'WhatsApp', kind: 'chat' },
  { id: 'farm', name: 'Phone farm', label: 'Phones', kind: 'farm', dim: true },
];

/** Pipeline hops. from/to: a station id, "landmark:<id>" or "brand:*". */
const HOPS: [string, string, string, string[]?][] = [
  ['landmark:drive', 'inbox', 'download'],
  ['inbox', 'intake', 'intake'],
  ['intake', 'transcribe', 'to GPU'],
  ['transcribe', 'landmark:runpod', 'whisper', ['queued', 'running', 'done']],
  ['transcribe', 'plan', 'transcript'],
  ['plan', 'landmark:claude', 'plan', ['queued', 'running', 'done']],
  ['plan', 'render', 'cut list'],
  ['render', 'landmark:runpod', 'render', ['queued', 'running', 'done']],
  ['render', 'landmark:fish', 'voice'],
  ['render', 'qa', 'file'],
  ['qa', 'copy', 'passed'],
  ['copy', 'landmark:openrouter', 'free copy'],
  ['copy', 'landmark:claude', 'opus copy'],
  ['copy', 'ready', 'copy'],
  ['ready', 'scheduled', 'approve'],
  ['scheduled', 'landmark:postiz', 'book'],
  ['scheduled', 'posted', 'post'],
  ['posted', 'landmark:instagram', 'live'],
  ['posted', 'landmark:tiktok', 'live'],
  ['posted', 'landmark:youtube', 'live'],
];

export function buildSpec(c: Command, brands: { id: string; name: string }[]): WorldSpec {
  const st = Object.fromEntries(c.factory.stations.map((s) => [s.id, s]));
  const departments = STATIONS.map((s) => ({ ...s, count: st[s.id]?.count ?? 0, running: st[s.id]?.running ?? 0, failed: st[s.id]?.failed ?? 0 }));
  const failShare = (id: string) => {
    const s = st[id];
    return s ? s.failed / Math.max(1, s.failed + s.count + 10) : 0;
  };
  const customFlows: CustomFlow[] = HOPS.map(([from, to, label, stages], i) => {
    const src = st[from as StationId];
    const color = WHERE_COLOR[(STATIONS.find((x) => x.id === (from.startsWith('landmark:') ? to : from))?.where) || 'cpu'];
    return {
      id: `hop${i}`, label, from, to, color, stages,
      rate: src ? Math.min(1.2, (src.count + src.running * 2) * 0.08) : 0.02,
      fail: failShare(from) > 0 ? { rate: failShare(from), message: `${label} failed` } : undefined,
    };
  });
  return {
    name: 'Creator OS',
    districts: brands.map((b, i) => ({ id: b.id, name: b.name, color: BRAND_COLORS[i % BRAND_COLORS.length], pieces: 0 })),
    landmarks: LANDMARKS,
    departments,
    customFlows,
  };
}

// ------------------------------------------------------------------ layout (world units, y up)
/** A station sits in its room (ROOMS below); services on an outer ring; brands as banners along the front edge. */
export function stationPos(i: number): [number, number] {
  const id = STATIONS[i]?.id;
  const r = ROOMS.find((x) => x.stations.includes(id));
  return r ? r.pos : [0, 0];
}
export function futurePos(i: number): [number, number] {
  return [(i - 2) * 9, 34];
}
export function landmarkPos(i: number, n: number): [number, number] {
  const a = Math.PI * 1.08 + (i / Math.max(1, n - 1)) * Math.PI * 0.84; // an arc behind the floor
  return [Math.cos(a) * 74, Math.sin(a) * 30 - 30];
}
export function districtPos(i: number, n: number): [number, number] {
  return [(i - (n - 1) / 2) * 14, 18];
}

/** Where an entity id ("inbox", "landmark:runpod", "brand:dan") sits. */
export function posOf(spec: WorldSpec, id: string): [number, number] {
  if (id.startsWith('landmark:')) {
    const i = spec.landmarks.findIndex((l) => l.id === id.slice(9));
    return landmarkPos(Math.max(0, i), spec.landmarks.length);
  }
  if (id.startsWith('brand:')) {
    const i = spec.districts.findIndex((d) => d.id === id.slice(6));
    return districtPos(Math.max(0, i), spec.districts.length);
  }
  const i = STATIONS.findIndex((s) => s.id === id);
  return i >= 0 ? stationPos(i) : [0, 0];
}

/** A live event -> the hop it travelled (for a packet) and whether it failed. */
export function hopFor(e: WorldEvent): { from: string; to: string; ok: boolean } | null {
  if (e.t === 'job') {
    const st = e.kind === 'plan' || e.kind === 'refix' ? 'plan' : e.kind === 'tts' ? 'render' : e.kind;
    const lm = st === 'plan' ? 'landmark:claude' : 'landmark:runpod';
    if (e.status === 'running') return { from: st, to: lm, ok: true };
    if (e.status === 'done') return { from: lm, to: st, ok: true };
    if (e.status === 'failed') return { from: lm, to: st, ok: false };
    return null;
  }
  if (e.t === 'piece') {
    const map: Record<string, [string, string]> = {
      planned: ['plan', 'render'], rendering: ['plan', 'render'], ready: ['qa', 'ready'], qa_failed: ['render', 'qa'],
      approved: ['ready', 'scheduled'], scheduled: ['scheduled', 'landmark:postiz'], posted: ['scheduled', 'posted'], rejected: ['ready', 'ready'],
    };
    const h = map[e.status];
    return h ? { from: h[0], to: h[1], ok: e.status !== 'qa_failed' && e.status !== 'rejected' } : null;
  }
  if (e.t === 'source') {
    const map: Record<string, [string, string]> = {
      new: ['landmark:drive', 'inbox'], uploaded: ['inbox', 'intake'], transcribing: ['intake', 'transcribe'],
      planning: ['transcribe', 'plan'], rendering: ['plan', 'render'], failed: ['intake', 'intake'],
    };
    const h = map[e.status];
    return h ? { from: h[0], to: h[1], ok: e.status !== 'failed' } : null;
  }
  if (e.t === 'usage') {
    const lm = e.provider === 'elevenlabs' ? 'fish' : e.provider === 'anthropic' ? 'claude' : e.provider;
    const st = e.kind === 'copy' ? 'copy' : e.kind === 'plan' || e.kind === 'refix' ? 'plan' : e.kind === 'transcribe' ? 'transcribe' : e.kind === 'qa' ? 'qa' : 'render';
    return { from: st, to: `landmark:${lm}`, ok: true };
  }
  return null;
}

// ------------------------------------------------------------------ rooms (the 3D floor, in pipeline order)
// The reference look: numbered rooms around a Brand Brain, agents at desks, a video wall, a shipping dock.
// Our order differs from a scripted-content shop: filming comes first (Drive / the app), then the machines.
export type RoomId = 'film' | 'research' | 'writers' | 'edit' | 'review' | 'shipping';
export interface Room {
  id: RoomId; n: number; name: string; what: string;
  stations: StationId[]; // whose counts the room shows; each opens its DetailSheet
  agents: string[]; // who works here (bots at the desks)
  prop: 'studio' | 'screens' | 'board' | 'timeline' | 'phones' | 'dock';
  pos: [number, number]; // floor centre; the room faces the middle of the floor
}
export const ROOMS: Room[] = [
  { id: 'film', n: 1, name: 'Film Studio', what: 'You film; Drive and the app bring it in', stations: ['inbox', 'intake'], agents: ['Watcher', 'Pairer'], prop: 'studio', pos: [-41, 0] },
  { id: 'research', n: 2, name: 'Research', what: 'Transcripts, niche research, what scaled', stations: ['transcribe'], agents: ['Whisper', 'Niche scout'], prop: 'screens', pos: [-24.5, -9] },
  { id: 'writers', n: 3, name: "Writers' Room", what: 'Opus plans the cuts; two writers do the copy', stations: ['plan', 'copy'], agents: ['Opus planner', 'Opus writer', 'Free writer'], prop: 'board', pos: [-8.2, -13] },
  { id: 'edit', n: 4, name: 'Edit Bay', what: 'GPU edits, voice, captions, then QA', stations: ['render', 'qa'], agents: ['Renderer', 'Voice', 'QA'], prop: 'timeline', pos: [8.2, -13] },
  { id: 'review', n: 5, name: 'Review', what: 'You swipe: approve, bin or fix', stations: ['ready'], agents: ['You'], prop: 'phones', pos: [24.5, -9] },
  { id: 'shipping', n: 6, name: 'Shipping Dock', what: 'Postiz books and posts to every platform', stations: ['scheduled', 'posted'], agents: ['Publisher', 'Hermes'], prop: 'dock', pos: [41, 0] },
];
export const roomOf = (id: string) => ROOMS.find((r) => r.id === id);
/** Extra stops on the tour bar (not pipeline rooms). */
export const PLACES = { brain: { name: 'Brand Brain', pos: [0, -27] as [number, number] }, growth: { name: 'Growth', pos: [-54, -22] as [number, number] }, calendar: { name: 'Calendar', pos: [54, -22] as [number, number] } };
/** Rooms open towards the viewer (a stage), not the middle: this point sits in front of the floor. */
export const VIEWER: [number, number] = [0, 46];
export const facing = (x: number, z: number) => Math.atan2(VIEWER[0] - x, VIEWER[1] - z);
