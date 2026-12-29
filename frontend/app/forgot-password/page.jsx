'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AuthShell from '../../components/AuthShell';
import AlertBanner from '../../components/AlertBanner';
import SubmitButton from '../../components/SubmitButton';
import { authApi } from '../../lib/api';
import { normalizeEmail, validateEmail } from '../../lib/validation';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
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

    setLoading(true);
    try {
      const response = await authApi.forgotPassword({ email: normalizedEmail });
      const cooldown = response?.data?.resendAfterSeconds ?? 60;
      const params = new URLSearchParams({
        email: normalizedEmail,
        purpose: 'password_reset',
        cooldown: String(cooldown),
      });
      router.push(`/verify-otp?${params.toString()}`);
    } catch (err) {
      setError(err.message || 'Unable to send reset code. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Forgot password"
      subtitle="Enter your email address and we will send a 6-digit code to reset your password."
      footer={
        <Link href="/login" className="font-semibold text-slate-900 hover:underline underline-offset-4">
          Back to sign in
        </Link>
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

        <SubmitButton loading={loading} loadingLabel="Sending reset code...">
          Send reset code
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
