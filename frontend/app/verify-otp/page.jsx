'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import AuthShell from '../../components/AuthShell';
import AlertBanner from '../../components/AlertBanner';
import OtpInput from '../../components/OtpInput';
import CountdownTimer from '../../components/CountdownTimer';
import SubmitButton from '../../components/SubmitButton';
import { authApi } from '../../lib/api';
import { normalizeEmail, validateEmail, validateOtp } from '../../lib/validation';

function VerifyOtpContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialEmail = normalizeEmail(searchParams.get('email') || '');
  const initialPurpose =
    searchParams.get('purpose') === 'password_reset' ? 'password_reset' : 'email_verification';
  const initialCooldown = Math.max(0, Number.parseInt(searchParams.get('cooldown') || '60', 10) || 0);

  const [email, setEmail] = useState(initialEmail);
  const [purpose] = useState(initialPurpose);
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(initialEmail ? initialCooldown : 0);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handleVerify(event) {
    event.preventDefault();
    if (loading) return;

    setError('');
    setSuccess('');

    const normalizedEmail = normalizeEmail(email);
    const emailErr = validateEmail(normalizedEmail);
    if (emailErr) {
      setError(emailErr);
      return;
    }

    const otpErr = validateOtp(otp);
    if (otpErr) {
      setError(otpErr);
      return;
    }

    setLoading(true);
    try {
      const response = await authApi.verifyOtp({
        email: normalizedEmail,
        otp,
        purpose,
      });

      if (purpose === 'password_reset') {
        const resetToken = response?.data?.resetToken || '';
        if (typeof window !== 'undefined' && resetToken) {
          sessionStorage.setItem('pw_reset_email', normalizedEmail);
          sessionStorage.setItem('pw_reset_token', resetToken);
        }
        router.push('/reset-password');
        return;
      }

      setSuccess(response?.message || 'Email verified successfully. Redirecting to sign in...');
      setTimeout(() => {
        router.push(`/login?verified=1&email=${encodeURIComponent(normalizedEmail)}`);
      }, 900);
    } catch (err) {
      setError(err.message || 'Verification failed. Please check your code and try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (resending || cooldown > 0) return;

    setError('');
    setSuccess('');

    const normalizedEmail = normalizeEmail(email);
    const emailErr = validateEmail(normalizedEmail);
    if (emailErr) {
      setError(emailErr);
      return;
    }

    setResending(true);
    try {
      const response = await authApi.sendOtp({ email: normalizedEmail, purpose });
      const nextCooldown = response?.data?.resendAfterSeconds ?? 60;
      setCooldown(nextCooldown);
      setOtp('');
      setSuccess(response?.message || 'If the email is eligible, a new code has been sent.');
    } catch (err) {
      const retryAfter = err?.details?.retryAfterSeconds;
      if (retryAfter) setCooldown(Number(retryAfter));
      setError(err.message || 'Unable to resend verification code.');
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthShell
      title={purpose === 'password_reset' ? 'Enter reset code' : 'Verify your email'}
      subtitle={
        initialEmail
          ? `Enter the 6-digit code sent to ${initialEmail}. Codes expire in 5 minutes.`
          : 'Enter your email address and the 6-digit verification code sent to your inbox.'
      }
      footer={
        <Link href="/login" className="font-semibold text-slate-900 hover:underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      <AlertBanner type="error" message={error} />
      <AlertBanner type="success" message={success} />

      <form onSubmit={handleVerify} className="space-y-5" noValidate>
        {!initialEmail ? (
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
        ) : null}

        <div>
          <label className="field-label">6-digit verification code</label>
          <OtpInput value={otp} onChange={setOtp} disabled={loading} />
        </div>

        <SubmitButton loading={loading} disabled={otp.length !== 6} loadingLabel="Verifying code...">
          Verify code
        </SubmitButton>
      </form>

      <div className="mt-5 flex items-center justify-between text-sm">
        <span className="text-slate-500">Didn&apos;t receive a code?</span>
        <CountdownTimer
          seconds={cooldown}
          onTick={setCooldown}
          onResend={handleResend}
          disabled={loading}
          resending={resending}
        />
      </div>
    </AuthShell>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense
      fallback={
        <AuthShell title="Verify your email" subtitle="Loading verification form...">
          <div className="h-24 flex items-center justify-center">
            <span className="h-6 w-6 rounded-full border-2 border-slate-300 border-t-slate-900 animate-spin" />
          </div>
        </AuthShell>
      }
    >
      <VerifyOtpContent />
    </Suspense>
  );
}
