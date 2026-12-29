'use client';

import { useEffect } from 'react';

export default function CountdownTimer({ seconds, onTick, onResend, disabled = false, resending = false }) {
  useEffect(() => {
    if (seconds <= 0) return undefined;
    const timer = setTimeout(() => {
      onTick(seconds - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [seconds, onTick]);

  if (seconds > 0) {
    return (
      <span className="text-sm text-slate-500">
        Resend code in <span className="font-mono font-medium text-slate-700">{seconds}s</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onResend}
      disabled={disabled || resending}
      className="text-sm font-semibold text-slate-900 underline underline-offset-4 hover:text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {resending ? 'Sending...' : 'Resend code'}
    </button>
  );
}
