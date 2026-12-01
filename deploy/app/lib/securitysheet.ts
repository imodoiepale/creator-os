import { q } from '@/lib/db';

// The Security sheet (deploy/SECURITY-DASHBOARD.md is the guide to read it). Every row carries three plain
// sentences: what this means, what the system already did, what you should do (often: nothing).

export type Explained = { what: string; did: string; you: string };

const SCENARIO_HINTS: [RegExp, Explained][] = [
  [/ssh/i, { what: 'Someone tried many passwords on the server\'s SSH login.', did: 'Their IP is banned at the edge for 4 hours.', you: 'Nothing, if SSH accepts keys only (PasswordAuthentication no).' }],
  [/appsec|vpatch|CVE|cve/i, { what: 'A request tried to exploit a known software flaw (a CVE) or a common web attack.', did: 'AppSec blocked the request before it reached the app.', you: 'Nothing. Many of these a day is normal internet noise.' }],
  [/probing|scan|crawl|bad-user-agent|sensitive-files|admin-interface/i, { what: 'A bot was scanning the site for weak spots (admin pages, .env files, old plugins).', did: 'Their IP is banned for 4 hours.', you: 'Nothing.' }],
  [/bf|brute|bruteforce/i, { what: 'Someone tried many logins in a row.', did: 'Their IP is banned and the app\'s own login brake also applies.', you: 'If it repeats from many countries, change the app passwords (npm run hash-password).' }],
  [/dos|flood/i, { what: 'Too many requests from one place in a short time.', did: 'The IP is banned for a while.', you: 'Nothing unless the app felt slow; then tell your admin.' }],
];

export function explainEvent(kind: string, scenario: string | null): Explained {
  switch (kind) {
    case 'crowdsec':
      return SCENARIO_HINTS.find(([re]) => re.test(scenario || ''))?.[1] ??
        { what: `CrowdSec saw suspicious traffic (${scenario || 'unknown rule'}).`, did: 'The IP is banned at the edge when the rule says so.', you: 'Nothing, unless it is your own IP (then add it to crowdsec/whitelist.yaml).' };
    case 'integrity':
      return { what: 'A protected file on the server changed (passwords file, compose files, SSH or sudo settings, or the code).', did: 'You got a WhatsApp alert; nothing was undone automatically.', you: 'If you or your admin changed it: run security-watch.sh --accept. If not: treat it as a break-in (guide: "Integrity alert").' };
    case 'heal':
      return { what: 'A service stopped answering its health check.', did: 'It was restarted automatically and you got a WhatsApp message.', you: 'Nothing if it happens rarely. Several times a day: send the creatoros doctor output to your admin.' };
    case 'disk':
      return { what: 'The server disk is almost full.', did: 'Nothing yet.', you: 'Run maintenance.sh, or delete old finished videos from R2/Drive.' };
    case 'cert':
      return { what: 'The HTTPS certificate is close to expiring.', did: 'Caddy/Traefik retry renewal on their own.', you: 'If it keeps showing, check that DNS still points at this server.' };
    case 'backup':
      return { what: 'The last database backup is more than a day old.', did: 'Nothing.', you: 'Run creatoros backup and check the nightly cron.' };
    case 'login_failed':
      return { what: 'A wrong username or password was typed in the app.', did: 'After 8 tries per IP (40 overall) in 10 minutes, logins pause.', you: 'Nothing for a few. Many from unknown IPs: change passwords and revoke sessions below.' };
    case 'injection_blocked':
      return { what: 'A message to Hermes/Claude looked like an attempt to change its instructions or pull secrets.', did: 'The message was not sent to the AI.', you: 'If it was a real question, rephrase it. If it came from someone else, check who has app or WhatsApp access.' };
    default:
      return { what: kind, did: '', you: '' };
  }
}

/** SECURITY.md section 6, the risks that remain after every patch, in the same plain style. */
export const OPEN_RISKS: ({ id: string } & Explained)[] = [
  { id: 'R1', what: 'Claude can still reach Anthropic and our R2 storage, so a tricked Claude could copy data out there.', did: 'Egress is limited to those hosts; Claude has its own minimal database role.', you: 'Nothing now; the "broker" design removes it later.' },
  { id: 'R2', what: 'R2 keys open the whole bucket, not one folder.', did: 'Keys stay server-side only.', you: 'Split raw and finished files into two buckets and turn on R2 versioning.' },
  { id: 'R3', what: 'The Drive login used for output can see your whole Drive.', did: 'The watcher uses a read-only login where set up.', you: 'Use a drive.file-scoped login when convenient.' },
  { id: 'R4', what: 'The RunPod key could start GPU spend.', did: 'A daily budget stop is in the orchestrator.', you: 'Set a spend limit in the RunPod console too.' },
  { id: 'R5', what: 'The page security policy allows inline scripts (Next.js needs it).', did: 'No user HTML is ever shown, so the risk is low.', you: 'Nothing.' },
  { id: 'R6', what: 'Video graphics templates load pinned scripts from a CDN without integrity hashes.', did: 'Versions are pinned.', you: 'Nothing.' },
  { id: 'R7', what: 'A stolen phone stays signed in.', did: 'Sessions are now revocable (below).', you: 'Lost a phone? Revoke its session here, then change that password.' },
  { id: 'R8', what: 'An injected plan could make a bad edit (a misleading caption).', did: 'Nothing posts without your swipe; injection attempts are blocked and listed here.', you: 'Keep reviewing before approving. Never auto-approve.' },
];

export async function securitySheet(days = 7) {
  const d = Math.max(1, Math.min(90, Math.floor(days)));
  const [byScenario, byCountry, byDay, recent, logins, injections, sessions] = await Promise.all([
    q<{ scenario: string; n: string; banned: string }>(
      `SELECT coalesce(scenario,'?') AS scenario, count(*) AS n, count(*) FILTER (WHERE (detail->>'banned')::boolean) AS banned
         FROM security_events WHERE kind = 'crowdsec' AND at > now() - make_interval(days => $1)
        GROUP BY 1 ORDER BY 2 DESC LIMIT 20`, [d]),
    q<{ country: string; n: string }>(
      `SELECT coalesce(country,'??') AS country, count(*) AS n FROM security_events
        WHERE kind = 'crowdsec' AND at > now() - make_interval(days => $1) GROUP BY 1 ORDER BY 2 DESC LIMIT 15`, [d]),
    q<{ day: string; attacks: string; logins_failed: string; injections: string }>(
      `SELECT to_char(day, 'YYYY-MM-DD') AS day,
              (SELECT count(*) FROM security_events e WHERE e.kind = 'crowdsec' AND e.at::date = day) AS attacks,
              (SELECT count(*) FROM audit_log a WHERE a.action = 'login_failed' AND a.at::date = day) AS logins_failed,
              (SELECT count(*) FROM audit_log a WHERE a.action = 'injection_blocked' AND a.at::date = day) AS injections
         FROM generate_series(current_date - ($1::int - 1), current_date, interval '1 day') AS day ORDER BY day`, [d]),
    q<{ id: string; at: string; kind: string; severity: string; scenario: string | null; ip: string | null; country: string | null; detail: unknown }>(
      `SELECT id, at, kind, severity, scenario, ip, country, detail FROM security_events
        WHERE kind <> 'crowdsec' OR severity <> 'info' ORDER BY at DESC LIMIT 50`),
    q<{ at: string; actor: string | null; ip: string | null }>(
      `SELECT at, actor, ip FROM audit_log WHERE action = 'login_failed' AND at > now() - make_interval(days => $1) ORDER BY at DESC LIMIT 50`, [d]),
    q<{ at: string; actor: string | null; target: string | null; detail: { layer?: string; reason?: string; sample?: string } | null }>(
      `SELECT at, actor, target, detail FROM audit_log WHERE action = 'injection_blocked' AND at > now() - make_interval(days => $1) ORDER BY at DESC LIMIT 50`, [d]),
    q<{ id: string; username: string; created_at: string; last_seen_at: string; ip: string | null; user_agent: string | null }>(
      `SELECT id, username, created_at, last_seen_at, ip, user_agent FROM sessions
        WHERE revoked_at IS NULL AND expires_at > now() ORDER BY last_seen_at DESC LIMIT 50`),
  ]);
  const n = (v: string) => Number(v);
  return {
    days: d,
    attacks: {
      total: byScenario.reduce((s, r) => s + n(r.n), 0),
      byScenario: byScenario.map((r) => ({ scenario: r.scenario, count: n(r.n), banned: n(r.banned), ...explainEvent('crowdsec', r.scenario) })),
      byCountry: byCountry.map((r) => ({ country: r.country, count: n(r.n) })),
    },
    timeline: byDay.map((r) => ({ day: r.day, attacks: n(r.attacks), loginsFailed: n(r.logins_failed), injections: n(r.injections) })),
    alerts: recent.map((r) => ({ ...r, ...explainEvent(r.kind, r.scenario) })),
    failedLogins: { count: logins.length, rows: logins, ...explainEvent('login_failed', null) },
    injections: { count: injections.length, rows: injections, ...explainEvent('injection_blocked', null) },
    sessions: sessions.map((s) => ({ ...s, id: s.id.slice(0, 8) })),
    openRisks: OPEN_RISKS,
  };
}
