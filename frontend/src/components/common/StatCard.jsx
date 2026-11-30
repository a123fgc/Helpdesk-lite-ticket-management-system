const TONES = {
  primary: 'bg-primary-soft text-primary',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  info: 'bg-info-soft text-info',
  muted: 'bg-muted text-ink-soft',
};

export default function StatCard({
  label,
  value,
  hint,
  tone = 'primary',
  icon,
  loading = false,
  className = '',
}) {
  const toneClass = TONES[tone] || TONES.primary;

  return (
    <div className={`card p-5 sm:p-6 ${className}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-sm font-medium text-ink-soft">{label}</div>
          {loading ? (
            <div className="mt-3 space-y-2">
              <div className="skeleton h-8 w-16" />
              <div className="skeleton h-3 w-24" />
            </div>
          ) : (
            <>
              <div className="mt-3 break-words text-3xl font-semibold tracking-tight text-ink">{value ?? '—'}</div>
              {hint && <div className="mt-1.5 text-xs leading-5 text-ink-muted">{hint}</div>}
            </>
          )}
        </div>
        {(icon || !loading) && (
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-control text-sm font-bold ${toneClass}`} aria-hidden="true">
            {icon || '•'}
          </span>
        )}
      </div>
    </div>
  );
}
