'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AuthShell from '../../components/AuthShell';
import AlertBanner from '../../components/AlertBanner';
import SubmitButton from '../../components/SubmitButton';
import { authApi } from '../../lib/api';
import { normalizeEmail, validateEmail, validatePassword } from '../../lib/validation';

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    if (loading) return;

    setError('');
    const normalizedEmail = normalizeEmail(email);

    const emailErr = validateEmail(normalizedEmail);
    if (emailErr) {
      setError(emailErr);
      return;
    }

    const passwordErr = validatePassword(password);
    if (passwordErr) {
      setError(passwordErr);
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const response = await authApi.register({ email: normalizedEmail, password });
      const cooldown = response?.data?.resendAfterSeconds ?? 60;
      const params = new URLSearchParams({
        email: normalizedEmail,
        purpose: 'email_verification',
        cooldown: String(cooldown),
      });
      router.push(`/verify-otp?${params.toString()}`);
    } catch (err) {
      setError(err.message || 'Unable to complete registration. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Create an account"
      subtitle="We will send a 6-digit verification code to confirm your email address."
      footer={
        <>
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-slate-900 hover:underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      <AlertBanner type="error" message={error} />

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
          <label htmlFor="password" className="field-label">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            placeholder="At least 8 characters with letters and numbers"
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="confirmPassword" className="field-label">
            Confirm password
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={loading}
            placeholder="Re-enter your password"
            className="input-field"
          />
        </div>

        <SubmitButton loading={loading} loadingLabel="Sending verification code...">
          Create account
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
