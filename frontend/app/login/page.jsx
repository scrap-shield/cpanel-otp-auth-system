'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import AuthShell from '../../components/AuthShell';
import AlertBanner from '../../components/AlertBanner';
import SubmitButton from '../../components/SubmitButton';
import { authApi } from '../../lib/api';
import { normalizeEmail, validateEmail } from '../../lib/validation';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialEmail = normalizeEmail(searchParams.get('email') || '');
  const justVerified = searchParams.get('verified') === '1';
  const passwordReset = searchParams.get('reset') === '1';

  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [unverifiedEmail, setUnverifiedEmail] = useState('');

  const infoMessage = justVerified
    ? 'Email verified successfully. Sign in to continue.'
    : passwordReset
    ? 'Password updated successfully. Sign in with your new password.'
    : '';

  async function handleSubmit(event) {
    event.preventDefault();
    if (loading) return;

    setError('');
    setUnverifiedEmail('');

    const normalizedEmail = normalizeEmail(email);
    const emailErr = validateEmail(normalizedEmail);
    if (emailErr) {
      setError(emailErr);
      return;
    }

    if (!password) {
      setError('Password is required.');
      return;
    }

    setLoading(true);
    try {
      await authApi.login({ email: normalizedEmail, password });
      router.push('/dashboard');
    } catch (err) {
      if (err.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(normalizedEmail);
      }
      setError(err.message || 'Unable to sign in. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Sign in"
      subtitle="Enter your verified email address and password to continue."
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link href="/register" className="font-semibold text-slate-900 hover:underline underline-offset-4">
            Create one
          </Link>
        </>
      }
    >
      <AlertBanner type="success" message={!error ? infoMessage : ''} />
      <AlertBanner type="error" message={error} />

      {unverifiedEmail ? (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
          Need to verify your email?{' '}
          <Link
            href={`/verify-otp?email=${encodeURIComponent(unverifiedEmail)}&purpose=email_verification&cooldown=0`}
            className="font-semibold underline underline-offset-4"
          >
            Enter verification code
          </Link>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="email" className="field-label">
            Email address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            placeholder="you@example.com"
            className="input-field"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="password" className="text-sm font-medium text-slate-700">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline underline-offset-4"
            >
              Forgot password?
            </Link>
          </div>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            placeholder="Enter your password"
            className="input-field"
          />
        </div>

        <SubmitButton loading={loading} loadingLabel="Signing in...">
          Sign in
        </SubmitButton>
      </form>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <AuthShell title="Sign in" subtitle="Loading sign-in form...">
          <div className="h-24 flex items-center justify-center">
            <span className="h-6 w-6 rounded-full border-2 border-slate-300 border-t-slate-900 animate-spin" />
          </div>
        </AuthShell>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
