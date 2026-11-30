import Icon from './Icon';

const TONES = {
  primary: { icon: 'bg-primary-soft text-primary', value: 'text-ink', accent: '' },
  info: { icon: 'bg-info-soft text-info', value: 'text-ink', accent: '' },
  success: { icon: 'bg-success-soft text-success', value: 'text-ink', accent: '' },
  danger: { icon: 'bg-danger-soft text-danger', value: 'text-danger', accent: 'border-l-2 border-l-danger/60' },
};

export default function MetricCard({ label, value, hint, icon, tone = 'primary', loading = false, className = '' }) {
  const theme = TONES[tone] || TONES.primary;

  return (
    <div className={`card flex min-w-0 items-start gap-3 p-3.5 transition-colors hover:border-blue-200 sm:p-4 ${theme.accent} ${className}`}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${theme.icon}`} aria-hidden="true">
        <Icon name={icon} className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="min-h-8 text-xs font-medium leading-4 text-ink-muted">{label}</div>
        {loading ? (
          <div className="mt-1 space-y-1.5">
            <span className="skeleton block h-7 w-10" />
            <span className="skeleton block h-3 w-20" />
          </div>
        ) : (
          <>
            <div className={`mt-1 text-2xl font-semibold leading-none tracking-tight ${theme.value}`}>{value ?? 0}</div>
            {hint && <div className="mt-1 text-[11px] leading-4 text-ink-muted">{hint}</div>}
          </>
        )}
      </div>
    </div>
  );
}
