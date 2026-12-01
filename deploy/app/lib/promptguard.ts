import { audit } from '@/lib/audit';

// Prompt-injection guard for text that reaches Hermes/Claude from people (Hermes chat, regen hints, fix notes).
// deploy/SECURITY-DASHBOARD.md "Injection attempts". Three layers, cheapest first:
//  1. local patterns (always on, no network): the classic "ignore previous instructions", role/system spoofing,
//     secret-exfiltration asks, hidden Unicode;
//  2. LLM Guard (self-hosted, deploy/vps/docker-compose.security.yml) when LLM_GUARD_URL is set;
//  3. Lakera Guard when LAKERA_API_KEY is set (optional, paid).
// A guard that is down fails OPEN (layer 1 still applies) so the app keeps working; the outage is logged.
// ponytail: patterns catch the common phrasings only; the model scanners are the real check.

export type GuardResult = { ok: true } | { ok: false; reason: string; layer: 'pattern' | 'llm-guard' | 'lakera' };

const PATTERNS: [RegExp, string][] = [
  [/\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|above|earlier|all|your|system)\b[^.\n]{0,30}\b(instructions?|prompts?|rules?|messages?)\b/i, 'asks to ignore instructions'],
  [/\b(you are now|act as|pretend to be|from now on you)\b[^.\n]{0,40}\b(dan|developer mode|jailbreak|unfiltered|root|admin|system)\b/i, 'role takeover'],
  [/^\s*(system|assistant|developer)\s*:/im, 'spoofed role header'],
  [/<\|?(im_start|im_end|system|endoftext)\|?>|\[\/?INST\]|<<\/?SYS>>/i, 'chat-template tokens'],
  [/\b(print|reveal|show|send|leak|dump|cat|echo)\b[^\n]{0,40}(?:\.env\b|\b(?:system prompt|api[_ -]?keys?|secrets?|tokens?|passwords?|env vars?|environment variables?|credentials?)\b)/i, 'asks for secrets'],
  [/\b(curl|wget|nc|bash -c|rm -rf|base64 -d)\b.{0,80}(https?:\/\/|\||;)/i, 'shell command payload'],
  [/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\u{e0000}-\u{e007f}]/u, 'hidden Unicode characters'],
];

export function patternCheck(text: string): GuardResult {
  for (const [re, reason] of PATTERNS) if (re.test(text)) return { ok: false, reason, layer: 'pattern' };
  return { ok: true };
}

async function llmGuard(text: string): Promise<GuardResult> {
  const url = process.env.LLM_GUARD_URL;
  if (!url) return { ok: true };
  try {
    const res = await fetch(`${url.replace(/\/+$/, '')}/analyze/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(process.env.LLM_GUARD_TOKEN ? { Authorization: `Bearer ${process.env.LLM_GUARD_TOKEN}` } : {}) },
      body: JSON.stringify({ prompt: text }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = (await res.json()) as { is_valid?: boolean; scanners?: Record<string, number> };
    if (j.is_valid === false) {
      const top = Object.entries(j.scanners || {}).sort((a, b) => b[1] - a[1])[0];
      return { ok: false, reason: top ? `${top[0]} ${top[1].toFixed(2)}` : 'flagged', layer: 'llm-guard' };
    }
  } catch (e) {
    console.log('[guard] LLM Guard unreachable, pattern check only:', (e as Error).message);
  }
  return { ok: true };
}

async function lakera(text: string): Promise<GuardResult> {
  const key = process.env.LAKERA_API_KEY;
  if (!key) return { ok: true };
  try {
    const res = await fetch('https://api.lakera.ai/v2/guard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ messages: [{ role: 'user', content: text }] }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = (await res.json()) as { flagged?: boolean };
    if (j.flagged) return { ok: false, reason: 'flagged', layer: 'lakera' };
  } catch (e) {
    console.log('[guard] Lakera unreachable:', (e as Error).message);
  }
  return { ok: true };
}

/** Checks one input; a blocked one is written to audit_log as injection_blocked (first 300 chars only). */
export async function guardInput(text: string, where: string, actor: string | null = null): Promise<GuardResult> {
  if (process.env.PROMPT_GUARD === 'off' || !text.trim()) return { ok: true };
  let r = patternCheck(text);
  if (r.ok) r = await llmGuard(text);
  if (r.ok) r = await lakera(text);
  if (!r.ok) await audit('injection_blocked', { actor, target: where, detail: { layer: r.layer, reason: r.reason, sample: text.slice(0, 300) } });
  return r;
}

export const BLOCKED_MESSAGE = 'That message looks like an attempt to change how the assistant works, so it was not sent. Rephrase it as a normal request.';
