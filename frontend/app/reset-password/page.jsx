'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AuthShell from '../../components/AuthShell';
import AlertBanner from '../../components/AlertBanner';
import OtpInput from '../../components/OtpInput';
import SubmitButton from '../../components/SubmitButton';
import { authApi } from '../../lib/api';
import { normalizeEmail, validateEmail, validateOtp, validatePassword } from '../../lib/validation';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedEmail = sessionStorage.getItem('pw_reset_email') || '';
      const savedToken = sessionStorage.getItem('pw_reset_token') || '';
      if (savedEmail) setEmail(savedEmail);
      if (savedToken) setResetToken(savedToken);
    }
    setReady(true);
  }, []);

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

    if (!resetToken) {
      const otpErr = validateOtp(otp);
      if (otpErr) {
        setError(otpErr);
        return;
      }
    }

    const passwordErr = validatePassword(newPassword);
    if (passwordErr) {
      setError(passwordErr);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await authApi.resetPassword({
        email: normalizedEmail,
        resetToken: resetToken || undefined,
        otp: resetToken ? undefined : otp,
        newPassword,
      });

      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('pw_reset_email');
        sessionStorage.removeItem('pw_reset_token');
      }

      router.push('/login?reset=1');
    } catch (err) {
      setError(err.message || 'Unable to reset password. Please try again.');
      if (err.code === 'INVALID_RESET_TOKEN' || err.code === 'RESET_TOKEN_USED') {
        setResetToken('');
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('pw_reset_token');
        }
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Set a new password"
      subtitle={
        resetToken
          ? `Your verification code for ${email} is confirmed. Choose a strong new password.`
          : 'Enter your email, 6-digit reset code, and your new password.'
      }
      footer={
        <Link href="/forgot-password" className="font-semibold text-slate-900 hover:underline underline-offset-4">
          Request a new code
        </Link>
      }
    >
      <AlertBanner type="error" message={error} />

      {!ready ? (
        <div className="h-24 flex items-center justify-center">
          <span className="h-6 w-6 rounded-full border-2 border-slate-300 border-t-slate-900 animate-spin" />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {!resetToken ? (
            <>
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
                <label className="field-label">6-digit reset code</label>
                <OtpInput value={otp} onChange={setOtp} disabled={loading} />
              </div>
            </>
          ) : null}

          <div>
            <label htmlFor="newPassword" className="field-label">
              New password
            </label>
            <input
              id="newPassword"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={loading}
              placeholder="At least 8 characters with letters and numbers"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="confirmPassword" className="field-label">
              Confirm new password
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
              placeholder="Re-enter your new password"
              className="input-field"
            />
          </div>

          <SubmitButton loading={loading} loadingLabel="Updating password...">
            Reset password
          </SubmitButton>
        </form>
      )}
    </AuthShell>
  );
}
