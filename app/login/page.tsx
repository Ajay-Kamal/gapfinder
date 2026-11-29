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
    <div className="login-shell">
      <section className="login-panel">
        <span className="eyebrow" style={{ color: 'rgba(255,255,255,.72)' }}>Study smarter</span>
        <h1>Turn weak spots into strengths.</h1>
        <p>Upload your material, find your knowledge gaps, and follow a revision plan built around the way you learn.</p>
      </section>
      <section className="login-form-wrap">
        <div className="card login-card">
          <span className="eyebrow">Welcome back</span>
          <h2 style={{ margin: '0 0 6px', fontSize: 28, letterSpacing: '-.03em' }}>Sign in to GapFinder</h2>
          <p className="muted" style={{ margin: '0 0 22px' }}>Continue to your study dashboard.</p>
          <div style={{ display: 'grid', gap: 10 }}>
            <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input type="password" placeholder="Password (min 6 chars)" value={password} onChange={(e) => setPassword(e.target.value)} />
            <div className="row" style={{ marginTop: 4 }}>
              <button className="btn" disabled={busy} onClick={() => go('in')}>{busy ? 'Signing in…' : 'Sign in'}</button>
              <button className="btn ghost" disabled={busy} onClick={() => go('up')}>Create account</button>
            </div>
            <button className="btn ghost" onClick={() => { setEmail('demo@gapfinder.dev'); setPassword('Demo@12345'); }}>Use demo credentials</button>
          </div>
          {err && <p className="err">{err}</p>}
        </div>
      </section>
    </div>
  );
}
