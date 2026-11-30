import { Link } from 'react-router-dom';
import TicketStatusBadge from './TicketStatusBadge';
import TicketCard from './TicketCard';
import EmptyState from '../common/EmptyState';
import { fmtCustomerName, fmtCustomerUpdate, fmtDate, fmtRequestSubject } from '../../utils/format';
import { useAuth } from '../../context/AuthContext';

export default function TicketList({
  tickets,
  basePath = '/customer/tickets',
  showCustomer = false,
  showAssignee = false,
  emptyTitle = 'No tickets match',
  emptyMessage = 'Try adjusting filters or search.',
  emptyAction,
}) {
  const { user } = useAuth();
  const isCustomer = user?.role === 'customer';

  if (!tickets || tickets.length === 0) {
    return <EmptyState title={emptyTitle} message={emptyMessage} action={emptyAction} />;
  }

  return (
    <>
      <div className="space-y-3 md:hidden">
        {tickets.map((ticket) => (
          <TicketCard
            key={ticket.id}
            ticket={ticket}
            to={`${basePath}/${ticket.id}`}
            showCustomer={showCustomer}
            showAssignee={showAssignee}
            customerMode={isCustomer}
          />
        ))}
      </div>

      <div className="card hidden overflow-hidden md:block">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Subject</th>
                <th scope="col">Category</th>
                {showCustomer && <th scope="col">Customer</th>}
                {showAssignee && <th scope="col">Assignee</th>}
                <th scope="col">Priority</th>
                <th scope="col">Status</th>
                <th scope="col">Created</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((ticket) => (
                <tr key={ticket.id}>
                  <td className="font-mono text-xs text-ink-muted">{ticket.ticket_number}</td>
                  <td className="max-w-sm">
                    <Link to={`${basePath}/${ticket.id}`} className="font-medium text-ink transition hover:text-primary">
                      {fmtRequestSubject(ticket.subject, ticket.ticket_number)}
                    </Link>
                    {isCustomer ? (
                      <span className="ml-2 text-xs text-ink-muted">{fmtCustomerUpdate(ticket)}</span>
                    ) : ticket.sla_breached ? (
                      <span className="ml-2 text-xs font-semibold text-danger">SLA</span>
                    ) : null}
                  </td>
                  <td className="text-ink-soft">{ticket.category_name}</td>
                  {showCustomer && <td className="text-ink-soft">{fmtCustomerName(ticket.created_by_name)}</td>}
                  {showAssignee && (
                    <td className="text-ink-soft">
                      {ticket.assigned_to_name || <span className="text-ink-muted">Unassigned</span>}
                      {ticket.assigned_to === user?.id && <span className="text-xs text-primary"> (you)</span>}
                    </td>
                  )}
                  <td><TicketStatusBadge priority={ticket.priority} /></td>
                  <td><TicketStatusBadge status={ticket.status} /></td>
                  <td className="whitespace-nowrap text-xs text-ink-muted">{fmtDate(ticket.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
