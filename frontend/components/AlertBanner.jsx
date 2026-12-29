'use client';

const STYLES = {
  error: 'bg-red-50 border-red-200 text-red-800',
  success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  info: 'bg-slate-50 border-slate-200 text-slate-700',
};

export default function AlertBanner({ type = 'info', message }) {
  if (!message) return null;
  const role = type === 'error' ? 'alert' : 'status';

  return (
    <div
      role={role}
      className={`rounded-xl border px-3.5 py-2.5 text-sm leading-snug mb-4 ${STYLES[type] || STYLES.info}`}
    >
      {message}
    </div>
  );
}
