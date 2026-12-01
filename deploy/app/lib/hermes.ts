// Hermes (lane C's agent on the VPS) over its OpenAI-compatible API: POST /v1/chat/completions
// {"model":"hermes-agent","messages":[...]} with Authorization: Bearer HERMES_API_KEY.
// X-Hermes-Session-Id keeps one conversation going. Internal network only; the key never reaches a browser.

export type HermesMsg = { role: 'system' | 'user' | 'assistant'; content: string };

export const hermesConfigured = () => !!(process.env.HERMES_API_URL && process.env.HERMES_API_KEY);

export async function hermesChat(messages: HermesMsg[], sessionId?: string, timeoutMs = 120_000): Promise<string> {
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
  const j = JSON.parse(text) as { choices?: { message?: { content?: string } }[] };
  return j.choices?.[0]?.message?.content?.trim() || '';
}

/**
 * Streamed answer: yields text chunks as Hermes writes them (OpenAI-style SSE, stream: true). A server that
 * ignores `stream` and answers with one JSON body is handled too (one chunk).
 */
export async function* hermesStream(messages: HermesMsg[], timeoutMs = 120_000): AsyncGenerator<string> {
  if (!hermesConfigured()) throw new Error('Hermes is not configured (HERMES_API_URL / HERMES_API_KEY)');
  const res = await fetch(`${process.env.HERMES_API_URL!.replace(/\/+$/, '')}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', Authorization: `Bearer ${process.env.HERMES_API_KEY}` },
    body: JSON.stringify({ model: 'hermes-agent', messages, stream: true }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok || !res.body) throw new Error(`Hermes ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
  if (!(res.headers.get('content-type') || '').includes('text/event-stream')) {
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const all = j.choices?.[0]?.message?.content || '';
    if (all) yield all;
    return;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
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
      try {
        const j = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] };
        const c = j.choices?.[0]?.delta?.content;
        if (c) yield c;
      } catch { /* keep-alive or partial line */ }
    }
  }
}
