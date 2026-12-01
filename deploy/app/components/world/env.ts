// Time of day, season and weather for the 3D world. Pure functions (no three.js), so the sky, the lights, the
// trees and the particles all read one answer, and scripts/check-world-env.mjs can test it.
//   time:    from the viewer's clock (sun up ~06:00, noon high, down ~18:30), or forced: day / golden / night
//   season:  from the month (northern-style calendar: Dec-Feb winter), or forced
//   weather: per day, seeded by the date so everyone sees the same sky that day, weighted by season, or forced

export type TimeMode = 'auto' | 'day' | 'golden' | 'night';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Weather = 'clear' | 'cloudy' | 'rain' | 'snow' | 'fog';
export interface EnvPick { time: TimeMode; season: Season | 'auto'; weather: Weather | 'auto' }
export interface Env {
  hour: number; // 0..24 (local, fractional)
  sunElevation: number; // degrees, < 0 below the horizon
  sunAzimuth: number; // radians, 0 = north, east at +PI/2
  daylight: number; // 0 night .. 1 full day (drives light intensity, bloom, lamps, stars)
  golden: number; // 0..1 near sunrise / sunset (warm tint)
  season: Season;
  weather: Weather;
}

export function seasonOf(month: number): Season {
  // month 0..11
  return month <= 1 || month === 11 ? 'winter' : month <= 4 ? 'spring' : month <= 7 ? 'summer' : 'autumn';
}

/** A stable 0..1 number per calendar day (mulberry32 on yyyymmdd). */
export function dayRand(d: Date): number {
  let t = (d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()) >>> 0;
  t += 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const WEATHER_ODDS: Record<Season, [Weather, number][]> = {
  spring: [['clear', 0.45], ['cloudy', 0.25], ['rain', 0.2], ['fog', 0.1]],
  summer: [['clear', 0.65], ['cloudy', 0.2], ['rain', 0.15]],
  autumn: [['clear', 0.3], ['cloudy', 0.3], ['rain', 0.25], ['fog', 0.15]],
  winter: [['snow', 0.4], ['cloudy', 0.25], ['clear', 0.25], ['fog', 0.1]],
};
export function weatherFor(season: Season, r: number): Weather {
  let acc = 0;
  for (const [w, p] of WEATHER_ODDS[season]) { acc += p; if (r < acc) return w; }
  return 'clear';
}

const FORCED_HOUR: Record<Exclude<TimeMode, 'auto'>, number> = { day: 12.5, golden: 18.1, night: 22 };

export function envAt(now: Date, pick: EnvPick): Env {
  const hour = pick.time === 'auto' ? now.getHours() + now.getMinutes() / 60 : FORCED_HOUR[pick.time];
  // sun: up 06:00, highest 12:15, down 18:30; a sine arc, 62° at noon
  const rise = 6, set = 18.5, span = set - rise;
  const t = (hour - rise) / span; // 0..1 while up
  const sunElevation = t >= 0 && t <= 1 ? Math.sin(Math.PI * t) * 62 : -Math.min(30, Math.min(Math.abs(hour - rise), Math.abs(hour - set - (hour < rise ? -24 : 0))) * 10);
  const sunAzimuth = Math.PI / 2 + Math.PI * Math.min(1, Math.max(0, t)); // east -> south -> west
  const daylight = Math.max(0, Math.min(1, (sunElevation + 6) / 18));
  const golden = sunElevation > -6 && sunElevation < 14 ? 1 - Math.abs(sunElevation - 4) / 10 : 0;
  const season = pick.season === 'auto' ? seasonOf(now.getMonth()) : pick.season;
  let weather = pick.weather === 'auto' ? weatherFor(season, dayRand(now)) : pick.weather;
  if (weather === 'snow' && season === 'summer' && pick.weather === 'auto') weather = 'rain';
  return { hour, sunElevation, sunAzimuth, daylight, golden: Math.max(0, Math.min(1, golden)), season, weather };
}

// ------------------------------------------------------------------ palette (premium light theme)
export const PAL = {
  ivory: '#f7f3ec', plaster: '#fbfaf7', sand: '#e9e1d3', stone: '#d8d0c2', oak: '#cfae86', walnut: '#8a6a4b',
  graphite: '#23262f', slate: '#5b6070', violet: '#7c5cff', lilac: '#b9a8ff', coral: '#ff7a59', sage: '#7fb59a',
  sky: '#8ec5ff', gold: '#e8b04a', rose: '#f4a6b8', mint: '#9fe0c5', glass: '#dfe9f3',
};
/** Tree canopy colours per season (a few shades so a row never looks cloned). */
export const CANOPY: Record<Season, string[]> = {
  spring: ['#f6b8c9', '#f9cfdc', '#9fd28f', '#b7e0a5'],
  summer: ['#5fa35a', '#6fb466', '#4f9150', '#82c077'],
  autumn: ['#e08a3c', '#d4612f', '#f0b64a', '#b9562a'],
  winter: ['#e9eef3', '#dfe6ee', '#cfd8e2', '#f4f7fa'],
};
/** Ground tint per season. */
export const GROUND: Record<Season, string> = { spring: '#c9deb3', summer: '#b4d29a', autumn: '#d9c39a', winter: '#e9eef3' };
