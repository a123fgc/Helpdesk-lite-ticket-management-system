import { Link } from 'react-router-dom';
import TicketStatusBadge from './TicketStatusBadge';
import { fmtRelative } from '../../utils/format';

export default function TicketCard({ ticket, to, showCustomer = false, showAssignee = false }) {
  const meta = [
    ticket.category_name,
    showCustomer && ticket.created_by_name,
    showAssignee && (ticket.assigned_to_name || 'Unassigned'),
    ticket.created_at ? fmtRelative(ticket.created_at) : null,
  ].filter(Boolean);

  return (
    <Link
      to={to}
      className="group block rounded-card border border-line bg-surface p-4 shadow-soft transition-colors hover:border-primary/30 hover:bg-primary-soft/40 sm:p-5"
    >
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:gap-4">
        <div className="min-w-0">
          <div className="break-words text-sm font-semibold leading-6 text-ink transition-colors group-hover:text-primary sm:text-base">
            <span className="mr-2 font-mono text-xs font-medium text-ink-muted">#{ticket.ticket_number}</span>
            {ticket.subject}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
            {meta.map((item, index) => (
              <span key={`${item}-${index}`} className="inline-flex items-center gap-2">
                {index > 0 && <span aria-hidden="true">·</span>}
                {item}
              </span>
            ))}
          </div>
        </div>
        <TicketStatusBadge status={ticket.status} priority={ticket.priority} sla={ticket.sla_breached} />
      </div>
    </Link>
  );
}
