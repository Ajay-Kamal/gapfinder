'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { browser } from '@/lib/browser';

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  async function go(mode: 'in' | 'up') {
    setBusy(true); setErr('');
    const sb = browser();
    const { data, error } = mode === 'in' ? await sb.auth.signInWithPassword({ email, password }) : await sb.auth.signUp({ email, password });
    if (error) setErr(error.message);
    else if (!data.session) setErr('Account created. Confirm your email, then sign in.');
    else { router.push('/'); router.refresh(); }
    setBusy(false);
  }
  return (
    <div className="card" style={{ maxWidth: 420, margin: '40px auto' }}>
      <h2>GapFinder AI</h2>
      <p className="muted">Find what you don’t know. Sign in or register.</p>
      <div style={{ display: 'grid', gap: 10 }}>
        <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input type="password" placeholder="Password (min 6 chars)" value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => go('in')}>Sign in</button>
          <button className="btn ghost" disabled={busy} onClick={() => go('up')}>Register</button>
        </div>
        <button className="btn ghost" onClick={() => { setEmail('demo@gapfinder.dev'); setPassword('Demo@12345'); }}>Fill demo credentials</button>
      </div>
      {err && <p className="err">{err}</p>}
    </div>
  );
}
