import { Link } from 'react-router-dom';
import Icon from '../common/Icon';
import { fmtCustomerName, fmtCustomerUpdate, fmtDuration, fmtRelative, fmtRequestSubject } from '../../utils/format';
import { PRIORITY_LABEL } from '../../utils/constants';
import { CARD_STATUS_LABEL, PRIORITY_TONE, STATUS_TONE, Pill } from './ticketStyles.jsx';

function slaInfo(ticket) {
  if (!ticket.sla_response_due_at || ['resolved', 'closed'].includes(ticket.status)) return null;

  const due = new Date(ticket.sla_response_due_at).getTime();
  const remaining = due - Date.now();
  if (ticket.sla_breached || remaining < 0) {
    return {
      label: `SLA: ${fmtDuration(Date.now() - due)} overdue`,
      className: 'text-danger',
    };
  }
  if (remaining < 4 * 60 * 60 * 1000) {
    return { label: `Due in ${fmtDuration(remaining)}`, className: 'text-warning' };
  }
  return { label: `Due in ${fmtDuration(remaining)}`, className: 'text-ink-muted' };
}

export default function TicketCard({ ticket, to, showCustomer = false, showAssignee = false, action = 'view', onPickUp, pickupPending = false, borderless = false, customerMode = false }) {
  const subject = fmtRequestSubject(ticket.subject, ticket.ticket_number);
  const sla = customerMode ? null : slaInfo(ticket);
  const breached = !customerMode && sla?.className === 'text-danger';
  const meta = [
    ticket.category_name && (
      <span key="category" className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-ink-soft ring-1 ring-inset ring-line">
        {ticket.category_name}
      </span>
    ),
    showCustomer && ticket.created_by_name && (
      <span key="customer" className="max-w-[9rem] truncate">{fmtCustomerName(ticket.created_by_name)}</span>
    ),
    showAssignee && (
      <span key="assignee" className="max-w-[9rem] truncate">{ticket.assigned_to_name || 'Unassigned'}</span>
    ),
    ticket.created_at && <span key="time">{fmtRelative(ticket.created_at)}</span>,
  ].filter(Boolean);

  return (
    <article className={`group relative overflow-hidden rounded-card ${borderless ? 'border border-transparent' : 'border border-line'} bg-surface shadow-soft transition hover:border-blue-200 hover:shadow-md focus-within:border-blue-200 focus-within:shadow-md`}>
      {breached && <span className="pointer-events-none absolute inset-y-0 left-0 z-[1] w-1 " aria-hidden="true" />}
      <Link to={to} className="absolute inset-0 z-0 rounded-card" aria-label={`View ticket #${ticket.ticket_number}: ${subject}`} />

      <div className={`pointer-events-none relative z-10 p-4 ${breached ? 'pl-5' : ''}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="shrink-0 font-mono text-xs font-medium text-ink-muted">#{ticket.ticket_number}</span>
              <h3 className="truncate text-sm font-semibold leading-6 text-ink transition-colors group-hover:text-primary sm:text-[15px]">
                {subject}
              </h3>
            </div>
            <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-ink-muted">
              {meta.map((item, index) => (
                <span key={item.key} className="inline-flex items-center gap-2">
                  {index > 0 && <span aria-hidden="true" className="text-line">·</span>}
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
            {ticket.priority && <Pill tone={PRIORITY_TONE[ticket.priority] || 'bg-muted text-ink-soft'}>{PRIORITY_LABEL[ticket.priority] || ticket.priority}</Pill>}
            {ticket.status && <Pill tone={STATUS_TONE[ticket.status] || 'bg-muted text-ink-soft'}>{CARD_STATUS_LABEL[ticket.status] || ticket.status}</Pill>}
          </div>
        </div>

        <div className={`mt-3 flex min-h-6 items-center justify-between gap-3 ${customerMode ? '' : 'border-t border-line-soft pt-2.5'}`}>
          {customerMode ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
              <Icon name="clock" className="h-3.5 w-3.5" />
              {fmtCustomerUpdate(ticket)}
            </span>
          ) : sla ? (
            <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${sla.className}`}>
              <Icon name="clock" className="h-3.5 w-3.5" />
              {sla.label}
            </span>
          ) : (
            <span className="text-[11px] font-medium text-ink-muted">No active SLA</span>
          )}

          {action === 'pickup' && onPickUp ? (
            <button
              type="button"
              disabled={pickupPending}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onPickUp(ticket);
              }}
              className="pointer-events-auto inline-flex items-center gap-1 rounded-md bg-primary-soft px-2 py-1 text-[11px] font-semibold text-primary opacity-100 transition-opacity hover:bg-primary hover:text-white disabled:cursor-wait disabled:opacity-60 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
            >
              {pickupPending ? 'Picking up…' : 'Pick up'}
              <Icon name="arrow" className="h-3 w-3" />
            </button>
          ) : (
            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold text-primary transition-opacity ${customerMode ? 'opacity-100' : 'opacity-100 md:opacity-0 md:group-hover:opacity-100'}`}>
              {customerMode ? 'View thread' : 'View'}
              <Icon name="arrow" className="h-3 w-3" />
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
