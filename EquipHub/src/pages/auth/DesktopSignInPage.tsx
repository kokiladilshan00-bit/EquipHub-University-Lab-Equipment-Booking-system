import React, { useState } from 'react';
import { apiRequest } from '../../lib/api.ts';
import { signInWithGoogle } from '../../lib/firebase.ts';

export function DesktopSignInPage() {
  const challenge = new URLSearchParams(window.location.hash.slice(1)).get('challenge') ?? '';
  const valid = /^[a-f0-9]{64}$/.test(challenge);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function approve() {
    setBusy(true);
    setStatus('');
    try {
      const result = await signInWithGoogle();
      const token = await result.user.getIdToken();
      await apiRequest('/api/auth/desktop/authorize', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ challenge }),
      }, false);
      setDone(true);
      setStatus('Sign-in approved. Return to the EquipHub desktop app.');
      window.history.replaceState(null, '', '/desktop-sign-in');
    } catch (err) { setStatus(err instanceof Error ? err.message : 'Sign-in failed.'); }
    finally { setBusy(false); }
  }
  return <main className="min-h-screen grid place-items-center p-6 bg-slate-50">
    <section className="max-w-md w-full rounded-2xl bg-white border border-slate-200 p-8 shadow-sm space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Sign in to EquipHub Desktop</h1>
      <p className="text-sm text-slate-600">Only approve if you started sign-in on your own desktop app.</p>
      {valid && !done && <button type="button" disabled={busy} onClick={approve} className="rounded-lg bg-[#0A192F] text-white w-full p-3 font-semibold disabled:opacity-50">{busy ? 'Signing in…' : 'Continue with Google'}</button>}
      <p role="status" className="text-sm">{valid ? status : done ? status : 'Invalid or expired sign-in request. Start again from EquipHub.'}</p>
    </section>
  </main>;
}
