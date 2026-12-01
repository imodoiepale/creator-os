'use client';
import { useState } from 'react';

export default function Login() {
  const [user, setUser] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: pw }) });
    setBusy(false);
    if (r.ok) window.location.href = '/home';
    else setErr((await r.json().catch(() => ({}))).error || 'Could not sign in');
  };
  return (
    <form className="login" onSubmit={submit}>
      <h1>DAN<br /><span>AUTOPILOT</span></h1>
      <p>Swipe right to post. Left to bin. Up to fix.</p>
      <input type="text" autoComplete="username" autoCapitalize="none" placeholder="Username" aria-label="Username" value={user} onChange={(e) => setUser(e.target.value)} autoFocus />
      <input type="password" autoComplete="current-password" placeholder="Password" aria-label="Password" value={pw} onChange={(e) => setPw(e.target.value)} />
      {err && <p className="warn">{err}</p>}
      <button className="btn-primary big" disabled={!user || !pw || busy}>{busy ? '…' : 'Sign in'}</button>
    </form>
  );
}
