import Link from 'next/link';
import AuthShell from '../components/AuthShell';

export default function HomePage() {
  return (
    <AuthShell
      title="Email OTP Authentication"
      subtitle="Verify your identity with a one-time 6-digit code sent directly to your inbox."
    >
      <div className="space-y-3">
        <Link
          href="/register"
          className="w-full inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          Create an account
        </Link>
        <Link
          href="/login"
          className="w-full inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50"
        >
          Sign in
        </Link>
      </div>

      <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-3 gap-3 text-center">
        <div>
          <p className="text-xs font-semibold text-slate-900">6-Digit OTP</p>
          <p className="mt-0.5 text-[11px] text-slate-500">5-min expiry</p>
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-900">HMAC Hashed</p>
          <p className="mt-0.5 text-[11px] text-slate-500">Never stored plain</p>
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-900">HttpOnly</p>
          <p className="mt-0.5 text-[11px] text-slate-500">Secure sessions</p>
        </div>
      </div>
    </AuthShell>
  );
}
