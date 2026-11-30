import { Link } from 'react-router-dom';
import Icon from '../common/Icon';
import { fmtCustomerUpdate, fmtRelative, fmtRequestSubject } from '../../utils/format';
import { PRIORITY_LABEL } from '../../utils/constants';
import { CARD_STATUS_LABEL, PRIORITY_TONE, STATUS_TONE, Pill } from './ticketStyles.jsx';

/** Two-row, customer-friendly request card used on the workspace dashboard. */
export default function CustomerRequestCard({ ticket, to }) {
  const subject = fmtRequestSubject(ticket.subject, ticket.ticket_number);

  return (
    <Link
      to={to}
      className="group block rounded-card border border-line bg-surface p-4 shadow-soft transition hover:border-blue-200 hover:shadow-md"
      aria-label={`View request #${ticket.ticket_number}: ${subject}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 font-mono text-xs font-medium text-ink-muted">#{ticket.ticket_number}</span>
          <h3 className="truncate text-sm font-semibold leading-6 text-ink transition-colors group-hover:text-primary sm:text-[15px]">
            {subject}
          </h3>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
          {ticket.priority && <Pill tone={PRIORITY_TONE[ticket.priority] || 'bg-muted text-ink-soft'}>{PRIORITY_LABEL[ticket.priority] || ticket.priority}</Pill>}
          {ticket.status && <Pill tone={STATUS_TONE[ticket.status] || 'bg-muted text-ink-soft'}>{CARD_STATUS_LABEL[ticket.status] || ticket.status}</Pill>}
        </div>
      </div>

      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
        {ticket.category_name && (
          <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-ink-soft ring-1 ring-inset ring-line">
            {ticket.category_name}
          </span>
        )}
        {ticket.created_at && <span>· {fmtRelative(ticket.created_at)}</span>}
        <span>· {fmtCustomerUpdate(ticket)}</span>
        <span className="ml-auto inline-flex items-center gap-1 font-semibold text-primary">
          View thread
          <Icon name="arrow" className="h-3.5 w-3.5" />
        </span>
      </div>
    </Link>
  );
}
