import { q } from '@/lib/db';
import { cachedIntegrations, postizConfigured } from '@/lib/postiz';

// /setup checklist (P8). Each integration: which deploy/.env keys it needs (presence only; values never leave the
// server), an optional live check from inside the stack, and a step-by-step guide that ends in the terminal command
// `creatoros connect <id>` (keys are typed there, hidden, and checked live; never into the app or a chat).

export type Guide = { steps: string[]; links: { label: string; url: string }[]; command?: string };
export type Item = { id: string; name: string; group: 'core' | 'content' | 'publish' | 'alerts'; optional?: boolean; keys: string[]; guide: Guide };
export type Status = Omit<Item, 'keys'> & { ok: boolean; missing: string[]; detail?: string };

export const ITEMS: Item[] = [
  { id: 'core', name: 'Server basics', group: 'core', keys: ['DOMAIN', 'POSTGRES_PASSWORD', 'APP_DB_PASSWORD', 'HERMES_API_KEY', 'WA_BRIDGE_TOKEN'],
    guide: { steps: ['On a fresh Ubuntu server: sudo bash deploy/install.sh (it generates every internal secret).', 'Already installed? creatoros init fills what is missing.'], links: [], command: 'creatoros init' } },
  { id: 'database', name: 'Database + security tables', group: 'core', keys: [],
    guide: { steps: ['Apply the schema and grants (safe to re-run).'], links: [], command: 'creatoros update --no-pull' } },
  { id: 'claude', name: 'Claude (plans and edits)', group: 'content', keys: ['CLAUDE_CODE_OAUTH_TOKEN'],
    guide: { steps: ['On your own computer install Claude Code and sign in with the Pro/Max account.', 'Run: claude setup-token and copy the token it prints (starts with sk-ant-oat).', 'On the server run the command below and paste it when asked (hidden).'],
      links: [{ label: 'Claude Code', url: 'https://claude.com/claude-code' }], command: 'creatoros connect claude' } },
  { id: 'runpod', name: 'RunPod GPU (renders)', group: 'content', keys: ['RUNPOD_API_KEY', 'RUNPOD_ENDPOINT_ID'],
    guide: { steps: ['RunPod console -> Settings -> API Keys -> Create (read/write).', 'Serverless -> your endpoint -> copy the endpoint id.', 'Set a spending limit in Billing.'],
      links: [{ label: 'API keys', url: 'https://www.runpod.io/console/user/settings' }, { label: 'Serverless', url: 'https://www.runpod.io/console/serverless' }], command: 'creatoros connect runpod' } },
  { id: 'r2', name: 'Cloudflare R2 (video storage)', group: 'content', keys: ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'],
    guide: { steps: ['Cloudflare dashboard -> R2 -> Create bucket.', 'R2 -> Manage API tokens -> Create token: Object Read & Write, only this bucket.', 'Copy the account id, access key id and secret.'],
      links: [{ label: 'R2', url: 'https://dash.cloudflare.com/?to=/:account/r2' }], command: 'creatoros connect r2' } },
  { id: 'drive', name: 'Google Drive (inbox and finals)', group: 'content', keys: ['DRIVE_INBOX_FOLDER_ID', 'DRIVE_OUTPUT_FOLDER_ID'],
    guide: { steps: ['Google Cloud console -> APIs & Services -> enable Drive API -> Credentials -> OAuth client "Desktop app" -> download JSON.', 'On your computer: python3 deploy/watcher/drive_login.py --client <that json> --out drive.json --write', 'Copy drive.json to the server: deploy/vps/secrets/drive.json', 'Folder ids are the part after /folders/ in each folder URL.'],
      links: [{ label: 'Credentials', url: 'https://console.cloud.google.com/apis/credentials' }], command: 'creatoros connect drive' } },
  { id: 'fish', name: 'Fish Audio (voice)', group: 'content', optional: true, keys: ['FISH_API_KEY'],
    guide: { steps: ['fish.audio -> API keys -> Create.', 'Voice id: open your voice model page, copy the id from the URL.'], links: [{ label: 'API keys', url: 'https://fish.audio/app/api-keys' }], command: 'creatoros connect fish' } },
  { id: 'openrouter', name: 'OpenRouter (second copy writer)', group: 'content', optional: true, keys: ['OPENROUTER_API_KEY'],
    guide: { steps: ['openrouter.ai -> Keys -> Create, with a credit limit.'], links: [{ label: 'Keys', url: 'https://openrouter.ai/settings/keys' }], command: 'creatoros connect openrouter' } },
  { id: 'postiz', name: 'Postiz (publishing)', group: 'publish', keys: ['POSTIZ_API_URL', 'POSTIZ_API_KEY'],
    guide: { steps: ['Open post.<your domain>. Registration is closed by default: set POSTIZ_DISABLE_REGISTRATION=false once, sign up, then remove it (SECURITY.md 7.3).', 'Postiz -> Settings -> Public API -> copy the key.', 'Connect each channel inside Postiz (below).'],
      links: [], command: 'creatoros connect postiz' } },
  { id: 'channels', name: 'Social channels (in Postiz)', group: 'publish', keys: [],
    guide: { steps: [
      'TikTok: developers.tiktok.com -> Manage apps -> create app, add Login Kit + Content Posting API, redirect URL https://post.<domain>/integrations/social/tiktok; put the client key/secret in deploy/.env (TIKTOK_CLIENT_ID/SECRET), then Postiz -> Add channel -> TikTok.',
      'Instagram + Facebook: developers.facebook.com -> create app (Business) -> add Instagram Graph API + Facebook Login; FACEBOOK_APP_ID/SECRET; Instagram must be a Business/Creator account linked to a Facebook Page.',
      'YouTube: Google Cloud console -> enable YouTube Data API v3 -> OAuth client (Web) with redirect https://post.<domain>/integrations/social/youtube; YOUTUBE_CLIENT_ID/SECRET.',
      'X: developer.x.com -> project + app with OAuth 1.0a read/write; X_API_KEY/X_API_SECRET.',
      'LinkedIn: linkedin.com/developers -> app with "Share on LinkedIn" + "Sign In with LinkedIn"; LINKEDIN_CLIENT_ID/SECRET.',
      'After editing deploy/.env: docker compose up -d postiz, then add the channel in Postiz. Full walkthrough: deploy/app/POSTIZ_SETUP.md.'],
      links: [{ label: 'TikTok developers', url: 'https://developers.tiktok.com/apps' }, { label: 'Meta developers', url: 'https://developers.facebook.com/apps' }, { label: 'Google credentials', url: 'https://console.cloud.google.com/apis/credentials' }, { label: 'X developers', url: 'https://developer.x.com/en/portal/dashboard' }, { label: 'LinkedIn developers', url: 'https://www.linkedin.com/developers/apps' }] } },
  { id: 'whatsapp', name: 'WhatsApp (alerts and Hermes)', group: 'alerts', keys: ['EVOLUTION_API_KEY', 'WA_ALLOWED_SENDERS'],
    guide: { steps: ['Run the command below on the server (it sets who may talk to Hermes and prepares the link).', 'Scan the QR code on this page with WhatsApp -> Settings -> Linked devices -> Link a device.', 'Pick alert groups: docker compose exec wa-bridge python bridge.py groups, then WA_ALERT_JIDS in deploy/.env.'],
      links: [], command: 'creatoros connect whatsapp' } },
  { id: 'telegram', name: 'Telegram (optional alerts)', group: 'alerts', optional: true, keys: ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'],
    guide: { steps: ['t.me/BotFather -> /newbot -> copy the token.', 't.me/userinfobot -> your Id.'], links: [{ label: 'BotFather', url: 'https://t.me/BotFather' }], command: 'creatoros connect telegram' } },
  { id: 'security', name: 'Security watch', group: 'alerts', keys: ['CROWDSEC_BOUNCER_KEY'],
    guide: { steps: ['creatoros init makes the key; install.sh adds the watch cron.', 'How to read it: deploy/SECURITY-DASHBOARD.md.'], links: [], command: 'creatoros init' } },
];

const evoUrl = () => (process.env.EVOLUTION_URL || 'http://evolution:8080').replace(/\/+$/, '');
const instance = () => process.env.WA_INSTANCE || 'dan-autopilot';
async function evo(path: string, init: RequestInit = {}) {
  return fetch(evoUrl() + path, { ...init, headers: { apikey: process.env.EVOLUTION_API_KEY || '', 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000) });
}

export async function whatsappState(): Promise<'open' | 'connecting' | 'close' | 'unknown'> {
  if (!process.env.EVOLUTION_API_KEY) return 'unknown';
  try {
    const r = await evo(`/instance/connectionState/${instance()}`);
    const j = (await r.json().catch(() => ({}))) as { instance?: { state?: string }; state?: string };
    const s = j.instance?.state || j.state;
    return s === 'open' || s === 'connecting' || s === 'close' ? s : 'unknown';
  } catch {
    return 'unknown';
  }
}

/** QR to link WhatsApp (data: URL), or null when already linked / Evolution unreachable. */
export async function whatsappQr(): Promise<{ state: string; qr: string | null }> {
  const state = await whatsappState();
  if (state === 'open' || !process.env.EVOLUTION_API_KEY) return { state, qr: null };
  try {
    let r = await evo(`/instance/connect/${instance()}`);
    if (r.status === 404) {
      await evo('/instance/create', { method: 'POST', body: JSON.stringify({ instanceName: instance(), qrcode: true, integration: 'WHATSAPP-BAILEYS' }) });
      r = await evo(`/instance/connect/${instance()}`);
    }
    const j = (await r.json().catch(() => ({}))) as { base64?: string; qrcode?: { base64?: string } };
    const qr = j.base64 || j.qrcode?.base64 || null;
    return { state, qr: qr && qr.startsWith('data:image/') ? qr : null };
  } catch {
    return { state, qr: null };
  }
}

async function live(id: string): Promise<{ ok: boolean; detail?: string } | null> {
  try {
    switch (id) {
      case 'database': {
        const r = await q<{ n: string }>(`SELECT count(*) AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('audit_log','sessions','rate_limits','security_events')`);
        const n = Number(r[0]?.n || 0);
        return { ok: n === 4, detail: n === 4 ? 'connected, security tables present' : `connected, ${4 - n} security table(s) missing` };
      }
      case 'postiz':
        if (!postizConfigured()) return null;
        await cachedIntegrations();
        return { ok: true, detail: 'API key accepted' };
      case 'channels': {
        if (!postizConfigured()) return { ok: false, detail: 'connect Postiz first' };
        const list = (await cachedIntegrations()).filter((i) => !i.disabled);
        const kinds = [...new Set(list.map((i) => i.identifier.replace(/-standalone$/, '')))];
        return { ok: list.length > 0, detail: list.length ? `${list.length} connected: ${kinds.join(', ')}` : 'no channel connected in Postiz yet' };
      }
      case 'whatsapp': {
        const s = await whatsappState();
        return { ok: s === 'open', detail: s === 'open' ? 'linked' : s === 'unknown' ? 'Evolution not reachable' : 'not linked: scan the QR below' };
      }
      default:
        return null;
    }
  } catch (e) {
    return { ok: false, detail: (e as Error).message.slice(0, 120) };
  }
}

export async function setupStatus(env: NodeJS.ProcessEnv = process.env): Promise<{ done: number; total: number; items: Status[] }> {
  const items = await Promise.all(ITEMS.map(async ({ keys, ...it }) => {
    const missing = keys.filter((k) => !env[k]?.trim());
    const l = missing.length ? null : await live(it.id);
    return { ...it, missing, ok: missing.length === 0 && (l?.ok ?? true), detail: missing.length ? `missing ${missing.join(', ')}` : l?.detail };
  }));
  const required = items.filter((i) => !i.optional);
  return { done: required.filter((i) => i.ok).length, total: required.length, items };
}
