import { STATUS_LABEL } from '../../utils/constants';

export const CARD_STATUS_LABEL = { ...STATUS_LABEL, waiting_on_customer: 'Waiting' };

export const PRIORITY_TONE = {
  urgent: 'bg-danger-soft text-danger',
  high: 'bg-warning-soft text-warning',
  medium: 'bg-info-soft text-info',
  low: 'bg-muted text-ink-soft',
};

export const STATUS_TONE = {
  open: 'bg-primary-soft text-primary',
  in_progress: 'bg-warning-soft text-warning',
  waiting_on_customer: 'bg-info-soft text-info',
  resolved: 'bg-success-soft text-success',
  closed: 'bg-muted text-ink-soft',
};

export function Pill({ tone, children }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold leading-4 ring-1 ring-inset ring-black/5 ${tone}`}>
      {children}
    </span>
  );
}
