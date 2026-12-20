'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api, ApiError } from '@/lib/client/api';
import { BrandMark } from '@/components/ui';
import { PasswordInput } from '@/components/password-input';

/**
 * Forgot password.
 *
 * Two steps on one page: the address, then the six-digit code it was sent
 * with a new password. The first step answers the same whether or not the
 * address has an account, so it cannot be used to find out who has one.
 */

const MIN_PASSWORD_LENGTH = 12;

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<'email' | 'code' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [note, setNote] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function sendCode(event?: React.FormEvent) {
    event?.preventDefault();
    setBusy(true); setError(undefined);
    try {
      const result = await api.post<{ message: string }>('/api/auth/password/forgot', { email });
      setNote(result.message);
      setStep('code');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not send the code.');
    } finally { setBusy(false); }
  }

  async function reset(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(undefined);
    try {
      await api.post('/api/auth/password/reset', { email, code, password });
      setStep('done');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not reset the password.');
    } finally { setBusy(false); }
  }

  return (
    <div className="centered">
      <div className="panel">
        <div style={{ marginBottom: 18 }}><BrandMark /></div>

        {step === 'email' && (
          <>
            <h2 style={{ margin: '0 0 4px', fontSize: 20 }}>Forgot your password?</h2>
            <p className="muted" style={{ margin: '0 0 18px' }}>
              Enter the email you signed up with and we’ll send you a six-digit code to set a new one.
            </p>
            <form onSubmit={sendCode} className="stack">
              <div>
                <label htmlFor="email">Email</label>
                <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              {error !== undefined && <p className="error">{error}</p>}
              <button className="primary" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send me a code'}</button>
            </form>
          </>
        )}

        {step === 'code' && (
          <>
            <h2 style={{ margin: '0 0 4px', fontSize: 20 }}>Set a new password</h2>
            <p className="muted" style={{ margin: '0 0 18px' }}>{note}</p>
            <form onSubmit={reset} className="stack">
              <div>
                <label htmlFor="code">Code</label>
                <input
                  id="code" inputMode="numeric" pattern="[0-9]*" maxLength={6} autoComplete="one-time-code" required
                  placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                />
              </div>
              <div>
                <label htmlFor="password">New password</label>
                <PasswordInput
                  id="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH}
                  value={password} onChange={(e) => setPassword(e.target.value)}
                />
                <p className="muted">At least {MIN_PASSWORD_LENGTH} characters. Length beats symbols.</p>
              </div>
              {error !== undefined && <p className="error">{error}</p>}
              <button className="primary" type="submit" disabled={busy || code.length !== 6 || password.length < MIN_PASSWORD_LENGTH}>
                {busy ? 'Saving…' : 'Set new password'}
              </button>
              <button type="button" className="ghost" disabled={busy} onClick={() => void sendCode()}>Send another code</button>
            </form>
          </>
        )}

        {step === 'done' && (
          <>
            <h2 style={{ margin: '0 0 4px', fontSize: 20 }}>Password changed</h2>
            <p className="muted" style={{ margin: '0 0 18px' }}>
              Sign in with your new password. For your safety, you’ve been signed out everywhere else.
            </p>
            <button className="primary" type="button" onClick={() => router.push('/signin')}>Sign in</button>
          </>
        )}

        <p className="muted" style={{ margin: '16px 0 0', textAlign: 'center' }}>
          Remembered it? <Link href="/signin">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
