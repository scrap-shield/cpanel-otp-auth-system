'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { authApi } from '../../lib/api';
import AlertBanner from '../../components/AlertBanner';

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Example';

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [sessionExpiresAt, setSessionExpiresAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadSession() {
      try {
        const response = await authApi.me();
        if (!active) return;
        setUser(response?.data?.user || null);
        setSessionExpiresAt(response?.data?.sessionExpiresAt || null);
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          router.replace('/login');
          return;
        }
        setError(err.message || 'Unable to verify your session.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadSession();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setError('');
    try {
      await authApi.logout();
      router.replace('/login');
    } catch (err) {
      setError(err.message || 'Unable to sign out right now.');
      setLoggingOut(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3">
          <span className="h-7 w-7 rounded-full border-2 border-slate-300 border-t-slate-900 animate-spin" />
          <p className="text-sm text-slate-600">Checking your session...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/dashboard" className="inline-flex items-center gap-2.5 text-slate-900 font-semibold">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white text-sm font-bold">
              {APP_NAME.charAt(0).toUpperCase()}
            </span>
            <span>{APP_NAME}</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loggingOut ? 'Signing out...' : 'Sign out'}
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
        <AlertBanner type="error" message={error} />

        {user ? (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">Account Dashboard</h1>
                  <p className="mt-1 text-sm text-slate-600">
                    You are signed in with a verified email and secure HttpOnly session cookie.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Email verified
                </span>
              </div>

              <dl className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6 border-t border-slate-100">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">Email</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-900 break-all">{user.email}</dd>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">Account ID</dt>
                  <dd className="mt-1 text-sm font-mono font-semibold text-slate-900">#{user.id}</dd>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">Member since</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-900">{formatDate(user.createdAt)}</dd>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide">Session expires</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-900">{formatDate(sessionExpiresAt)}</dd>
                </div>
              </dl>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
