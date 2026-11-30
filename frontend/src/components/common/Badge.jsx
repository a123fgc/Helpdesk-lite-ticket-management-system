import { STATUS_COLOR, PRIORITY_COLOR } from '../../utils/constants';

const TONES = {
  success: 'bg-success-soft text-success ring-success/20',
  warning: 'bg-warning-soft text-warning ring-warning/20',
  danger: 'bg-danger-soft text-danger ring-danger/20',
  info: 'bg-info-soft text-info ring-info/20',
  muted: 'bg-muted text-ink-soft ring-line',
};

const FALLBACK = TONES.muted;

export default function Badge({ children, tone, className = '' }) {
  const cls = STATUS_COLOR[tone] || PRIORITY_COLOR[tone] || TONES[tone] || FALLBACK;

  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold leading-4 ring-1 ring-inset ${cls} ${className}`}>
      {children}
    </span>
  );
}
