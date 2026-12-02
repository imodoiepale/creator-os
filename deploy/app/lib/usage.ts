import type { Scope } from './scope';
import { q } from './db';

// Usage meter (schema.sql usage_events + usage_budgets). recordUsage() is called after every paid call the app
// makes itself (Anthropic drafter, Hermes chat/regen); the orchestrator writes its own rows (common.record_usage).
// The insert trigger NOTIFYs creator_events, so the live meter on /api/events moves without polling.

export type Provider = 'claude' | 'anthropic' | 'openrouter' | 'hermes' | 'fish' | 'elevenlabs' | 'runpod';
export interface UsageRow {
  provider: Provider; kind: string; model?: string | null; brand?: string | null; piece_id?: string | null;
  tokens_in?: number; tokens_out?: number; cached_tokens?: number; gpu_s?: number; chars?: number; usd?: number; est?: boolean;
}

/** Never throws: a meter must not fail the request it measures. */
export async function recordUsage(u: UsageRow): Promise<void> {
  try {
    await q(
      `INSERT INTO usage_events (provider, kind, model, brand, piece_id, tokens_in, tokens_out, cached_tokens, gpu_s, chars, usd, est)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [u.provider, u.kind, u.model ?? null, u.brand ?? null, u.piece_id ?? null, Math.round(u.tokens_in || 0), Math.round(u.tokens_out || 0),
        Math.round(u.cached_tokens || 0), u.gpu_s || 0, Math.round(u.chars || 0), u.usd || 0, !!u.est],
    );
  } catch (e) {
    console.error('[usage] insert failed', (e as Error).message);
  }
}

/** Anthropic list prices per million tokens (in, out) for estimates when the API gives no cost. */
const PER_M: Record<string, [number, number]> = { 'claude-opus-5-5': [5, 25], 'claude-sonnet-5-5': [3, 15], 'claude-haiku-5-5': [1, 5] };
export function anthropicUsd(model: string, u: { input_tokens?: number | null; output_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }): number {
  const [i, o] = PER_M[model] || PER_M['claude-opus-5-5'];
  return ((u.input_tokens || 0) * i + (u.cache_creation_input_tokens || 0) * i * 1.25 + (u.cache_read_input_tokens || 0) * i * 0.1 + (u.output_tokens || 0) * o) / 1e6;
}

export interface MeterProvider { provider: string; usd: number; budget: number | null; tokens: number; gpu_s: number; chars: number; calls: number }
export interface Meter { providers: MeterProvider[]; usd_today: number; tokens_per_min: number; gpu_s_today: number; at: string }

/** Today (UTC day) per provider vs its daily budget, plus tokens in the last 10 minutes as a rate. */
export async function meter(brand: Scope): Promise<Meter> {
  const rows = await q<MeterProvider>(
    `WITH u AS (SELECT * FROM usage_events WHERE ts >= date_trunc('day', now()) AND (brand = ANY($1::text[])))
     SELECT coalesce(u.provider, b.provider) AS provider, coalesce(sum(u.usd), 0)::float8 AS usd, max(b.daily_usd)::float8 AS budget,
            coalesce(sum(u.tokens_in + u.tokens_out), 0)::float8 AS tokens, coalesce(sum(u.gpu_s), 0)::float8 AS gpu_s,
            coalesce(sum(u.chars), 0)::float8 AS chars, count(u.id)::int AS calls
     FROM u FULL JOIN usage_budgets b ON b.provider = u.provider
     GROUP BY 1 ORDER BY 2 DESC, 1`,
    [brand],
  );
  const [r] = await q<{ t: number }>(
    `SELECT coalesce(sum(tokens_in + tokens_out), 0)::float8 / 10 AS t FROM usage_events
     WHERE ts > now() - interval '10 minutes' AND (brand = ANY($1::text[]))`, [brand]);
  return {
    providers: rows,
    usd_today: rows.reduce((a, p) => a + p.usd, 0),
    tokens_per_min: r?.t || 0,
    gpu_s_today: rows.reduce((a, p) => a + p.gpu_s, 0),
    at: new Date().toISOString(),
  };
}
