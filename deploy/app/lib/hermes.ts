// Hermes (lane C's agent on the VPS) over its OpenAI-compatible API: POST /v1/chat/completions
// {"model":"hermes-agent","messages":[...]} with Authorization: Bearer HERMES_API_KEY.
// X-Hermes-Session-Id keeps one conversation going. Internal network only; the key never reaches a browser.
import { recordUsage } from './usage';

export type HermesMsg = { role: 'system' | 'user' | 'assistant'; content: string };

export const hermesConfigured = () => !!(process.env.HERMES_API_URL && process.env.HERMES_API_KEY);

type Use = { kind: string; brand?: string | null; piece_id?: string | null };
type OaUsage = { prompt_tokens?: number; completion_tokens?: number; cost?: number } | undefined;
/** Hermes rides on OpenRouter; its per-call `usage` (when sent) goes to the meter, marked as an estimate. */
const meterHermes = (u: OaUsage, use: Use, chars: number) =>
  recordUsage({
    provider: 'hermes', model: 'hermes-agent', ...use, tokens_in: u?.prompt_tokens, tokens_out: u?.completion_tokens,
    usd: u?.cost, chars: u ? 0 : chars, est: true,
  });

export async function hermesChat(messages: HermesMsg[], sessionId?: string, timeoutMs = 120_000, use: Use = { kind: 'chat' }): Promise<string> {
  if (!hermesConfigured()) throw new Error('Hermes is not configured (HERMES_API_URL / HERMES_API_KEY)');
  const res = await fetch(`${process.env.HERMES_API_URL!.replace(/\/+$/, '')}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.HERMES_API_KEY}`,
      ...(sessionId ? { 'X-Hermes-Session-Id': sessionId } : {}),
    },
    body: JSON.stringify({ model: 'hermes-agent', messages }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Hermes ${res.status}: ${text.slice(0, 300)}`);
  const j = JSON.parse(text) as { choices?: { message?: { content?: string } }[]; usage?: OaUsage };
  const out = j.choices?.[0]?.message?.content?.trim() || '';
  void meterHermes(j.usage, use, out.length);
  return out;
}

/**
 * Streamed answer: yields text chunks as Hermes writes them (OpenAI-style SSE, stream: true). A server that
 * ignores `stream` and answers with one JSON body is handled too (one chunk).
 */
export async function* hermesStream(messages: HermesMsg[], timeoutMs = 120_000, use: Use = { kind: 'regen' }): AsyncGenerator<string> {
  if (!hermesConfigured()) throw new Error('Hermes is not configured (HERMES_API_URL / HERMES_API_KEY)');
  const res = await fetch(`${process.env.HERMES_API_URL!.replace(/\/+$/, '')}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', Authorization: `Bearer ${process.env.HERMES_API_KEY}` },
    body: JSON.stringify({ model: 'hermes-agent', messages, stream: true, stream_options: { include_usage: true } }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok || !res.body) throw new Error(`Hermes ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
  if (!(res.headers.get('content-type') || '').includes('text/event-stream')) {
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: OaUsage };
    const all = j.choices?.[0]?.message?.content || '';
    void meterHermes(j.usage, use, all.length);
    if (all) yield all;
    return;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let usage: OaUsage;
  let chars = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i: number;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') return;
        let c: string | undefined;
        try {
          const j = JSON.parse(data) as { choices?: { delta?: { content?: string } }[]; usage?: OaUsage };
          if (j.usage) usage = j.usage;
          c = j.choices?.[0]?.delta?.content;
        } catch { /* keep-alive or partial line */ }
        if (c) { chars += c.length; yield c; }
      }
    }
  } finally {
    void meterHermes(usage, use, chars); // also when [DONE] returns early or the caller stops reading
  }
}
