'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { Brand, Button, ErrorBox, Field, Notice, TextInput } from '@/components/ui';
import { authApi } from '@/lib/client/api';
import { errorText } from '@/lib/client/use-load';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [needMfa, setNeedMfa] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authApi.login(email.trim(), password, needMfa ? mfaCode.trim() : undefined);
      router.replace('/admin');
    } catch (caught) {
      const message = errorText(caught);
      if (message.toLowerCase().includes('6-digit')) {
        setNeedMfa(true);
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-navy flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Brand light subtitle="Super Admin Portal" />
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-3xl bg-white p-7 shadow-2xl">
          <div>
            <h1 className="text-xl font-extrabold">Admin sign in</h1>
            <p className="mt-1 text-sm text-muted">Sandbox — virtual money only. Staff accounts only.</p>
          </div>
          {params.get('expired') === '1' && <Notice kind="info" message="Your session ended. Please sign in again." />}
          {error !== null && <ErrorBox message={error} />}
          <Field label="Email">
            <TextInput type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
          <Field label="Password">
            <TextInput type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
          </Field>
          {needMfa && (
            <Field label="Authenticator code">
              <TextInput
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={mfaCode}
                onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, ''))}
              />
            </Field>
          )}
          <div className="pt-2">
            <Button type="submit" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
