'use client';
import { useCallback, useEffect, useState } from 'react';
import { useNav } from './nav';
import { useReview } from './review';
import { api } from './api';
import { BRANDS } from '@/lib/brands';
import { brandsWith, reloadMe, useMe } from './me';
import { IconChevron } from './Icons';
import { UserAvatar, toAvatar } from './UserAvatar';
import type { Member, Role } from '@/lib/team';

const ROLE_TXT: Record<Role, string> = { owner: 'Owner · approves and rejects', editor: 'Editor · fixes rejected pieces with Claude' };

/** Profile → Team: who signs in to each account and as what. Owners add / remove people and set roles;
 *  everyone can change their own picture and name. */
export function Team() {
  const nav = useNav();
  const me = useMe();
  const { brand } = useReview();
  const owned = brandsWith(me, 'owner');
  const [list, setList] = useState<Member[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [to, setTo] = useState('');
  const [form, setForm] = useState({ username: '', display_name: '', password: '', owner: false, editor: true, avatar: '' });
  useEffect(() => { if (!to && owned.length) setTo(brand !== 'all' && owned.includes(brand) ? brand : owned[0]); }, [owned, to, brand]);

  const load = useCallback(() => {
    api.get<{ members: Member[] }>('/api/team').then((r) => setList(r.members)).catch((e) => setErr((e as Error).message));
  }, []);
  useEffect(load, [load]);

  const send = async (body: object) => {
    setBusy(true); setErr('');
    try { await api.send('/api/team', 'POST', body); load(); return true; }
    catch (e) { setErr((e as Error).message); return false; }
    finally { setBusy(false); }
  };
  const pic = async (f: File | undefined, then: (d: string) => void) => { if (f) then(await toAvatar(f)); };
  const isOwner = (b: string) => (me.roles[b] || []).includes('owner');

  return (
    <div className="page rules team">
      <header className="appbar">
        <button className="appbar-btn" aria-label="Back" onClick={nav.pop}><IconChevron dir="left" /></button>
        <div className="appbar-title center"><b>Team</b><span>who signs in, and as what</span></div>
        <span className="appbar-btn" />
      </header>

      {owned.length > 0 && (
        <form className="rule-new" onSubmit={async (e) => {
          e.preventDefault();
          const roles = [form.owner && 'owner', form.editor && 'editor'].filter(Boolean);
          if (await send({ action: 'save', brand: to, username: form.username, display_name: form.display_name, password: form.password, roles, ...(form.avatar ? { avatar: form.avatar } : {}) }))
            setForm({ username: '', display_name: '', password: '', owner: false, editor: true, avatar: '' });
        }}>
          <b>Add a team member</b>
          <div className="team-new">
            <label className="team-pic" aria-label="Picture">
              <UserAvatar name={form.username || '+'} src={form.avatar || null} size={52} />
              <input type="file" accept="image/*" hidden onChange={(e) => pic(e.target.files?.[0], (d) => setForm({ ...form, avatar: d }))} />
            </label>
            <div className="team-fields">
              <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase().trim() })} placeholder="login name (e.g. aktorking)" autoComplete="off" autoCapitalize="none" required />
              <input value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} placeholder="display name (optional)" />
              <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="password (8+ characters; empty = keep)" autoComplete="new-password" />
            </div>
          </div>
          <div className="rule-row team-roles">
            <select value={to} onChange={(e) => setTo(e.target.value)} aria-label="Account">
              {owned.map((b) => <option key={b} value={b}>{BRANDS[b].name}</option>)}
            </select>
            <label><input type="checkbox" checked={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.checked })} /> Owner</label>
            <label><input type="checkbox" checked={form.editor} onChange={(e) => setForm({ ...form, editor: e.target.checked })} /> Editor</label>
            <button className="prof-btn" disabled={busy || !form.username || (!form.owner && !form.editor)}>Save</button>
          </div>
        </form>
      )}
      {err && <p className="warn pad">{err}</p>}

      {me.brands.map((b) => (
        <section key={b} className="team-brand">
          <h3 className="pad">{BRANDS[b].name}</h3>
          <ul className="rule-list">
            {list === null && <li className="muted">Loading…</li>}
            {list?.filter((m) => m.brand === b).map((m) => (
              <li key={m.username} className="rule team-row">
                <label className="team-pic" aria-label={`Picture of ${m.username}`} title={isOwner(b) || m.username === me.user ? 'Change picture' : undefined}>
                  <UserAvatar name={m.display_name || m.username} src={m.avatar} size={44} />
                  {(isOwner(b) || m.username === me.user) && (
                    <input type="file" accept="image/*" hidden onChange={(e) => pic(e.target.files?.[0], async (d) => { await send({ action: 'save', brand: b, username: m.username, roles: m.roles, avatar: d }); if (m.username === me.user) reloadMe(); })} />
                  )}
                </label>
                <div className="team-who">
                  <b>{m.display_name || m.username}{m.username === me.user ? ' (you)' : ''}</b>
                  <span className="muted">@{m.username}{m.has_password ? '' : ' · signs in with the server login'}</span>
                  <span className="team-badges">{m.roles.map((r) => <i key={r} className={`role-b ${r}`} title={ROLE_TXT[r]}>{r}</i>)}</span>
                </div>
                {isOwner(b) && (
                  <div className="team-acts">
                    {(['owner', 'editor'] as Role[]).map((r) => (
                      <button key={r} className={`prof-btn sm ${m.roles.includes(r) ? 'on' : ''}`} disabled={busy}
                        onClick={() => {
                          const roles = m.roles.includes(r) ? m.roles.filter((x) => x !== r) : [...m.roles, r];
                          if (roles.length) send({ action: 'save', brand: b, username: m.username, roles });
                        }}>{m.roles.includes(r) ? '✓ ' : ''}{r}</button>
                    ))}
                    {m.username !== me.user && <button className="prof-btn sm danger" disabled={busy} onClick={() => confirm(`Remove ${m.username} from ${BRANDS[b].name}?`) && send({ action: 'remove', brand: b, username: m.username })}>Remove</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="muted tiny pad">Owners see the Review queue and approve or reject. Editors get every rejected piece in their Editor inbox with the owner&apos;s reason, write the fix notes and send it to Claude; the fixed piece comes back to the owner. One person can be both.</p>
    </div>
  );
}
