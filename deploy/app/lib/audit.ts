import { q } from '@/lib/db';

// Append-only audit trail (schema.sql "audit_log"; the app role has no UPDATE/DELETE on it).
// Never throws: a failed audit write must not break the action it records. Never pass secrets in detail.
export async function audit(action: string, opts: { actor?: string | null; target?: string; ip?: string; detail?: Record<string, unknown> } = {}): Promise<void> {
  try {
    await q(`INSERT INTO audit_log (actor, action, target, ip, detail) VALUES ($1, $2, $3, $4, $5)`, [
      opts.actor ?? null, action.slice(0, 64), opts.target?.slice(0, 200) ?? null, opts.ip ?? null,
      opts.detail ? JSON.stringify(opts.detail).slice(0, 4000) : null,
    ]);
  } catch (e) {
    console.error('[audit]', action, (e as Error).message);
  }
}
