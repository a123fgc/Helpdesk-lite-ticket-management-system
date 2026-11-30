import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/common/PageHeader';
import SectionCard from '../../components/common/SectionCard';
import MetricCard from '../../components/common/MetricCard';
import Icon from '../../components/common/Icon';
import Alert from '../../components/common/Alert';
import EmptyState from '../../components/common/EmptyState';
import { Skeleton } from '../../components/common/Skeleton';
import TicketCard from '../../components/tickets/TicketCard';
import { useTickets } from '../../hooks/useTickets';
import { useAuth } from '../../hooks/useAuth';
import { ticketsApi } from '../../api/endpoints';
import { PRIORITIES, STATUSES, STATUS_LABEL, PRIORITY_LABEL } from '../../utils/constants';
import { fmtCustomerName } from '../../utils/format';

const VISIBLE_TICKETS = 5;
const SCAN_LIMIT = 100; // API maximum: the dashboard works from the latest page.
const CARD_STATUS_LABEL = { ...STATUS_LABEL, waiting_on_customer: 'Waiting' };

function isToday(value) {
  if (!value) return false;
  const date = new Date(value);
  const now = new Date();
  return date.getFullYear() === now.getFullYear()
    && date.getMonth() === now.getMonth()
    && date.getDate() === now.getDate();
}

export default function AgentDashboard() {
  const { user } = useAuth();
  const ticketsState = useTickets({ limit: SCAN_LIMIT });
  const assignedCountState = useTickets({ mine: 'true', limit: 1 });
  const openCountState = useTickets({ status: 'open', unassigned: 'true', limit: 1 });

  const [filters, setFilters] = useState({ search: '', priority: '', status: '' });
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [pickingUp, setPickingUp] = useState(null);

  const firstName = (user?.full_name || '').split(' ')[0] || 'there';
  const tickets = ticketsState.data || [];
  const loading = ticketsState.loading || assignedCountState.loading || openCountState.loading;
  const error = ticketsState.error || assignedCountState.error || openCountState.error;

  const metrics = useMemo(() => {
    const active = tickets.filter((ticket) => !['resolved', 'closed'].includes(ticket.status));
    return {
      assigned: assignedCountState.total ?? 0,
      open: openCountState.total ?? 0,
      urgent: active.filter((ticket) => ticket.sla_breached || ticket.priority === 'urgent').length,
      resolvedToday: tickets.filter((ticket) => ['resolved', 'closed'].includes(ticket.status) && isToday(ticket.resolved_at)).length,
    };
  }, [tickets, assignedCountState.total, openCountState.total]);

  const filtered = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    return tickets.filter((ticket) => {
      const matchesQuery = !query
        || ticket.subject.toLowerCase().includes(query)
        || String(ticket.ticket_number).includes(query)
        || fmtCustomerName(ticket.created_by_name).toLowerCase().includes(query);
      const matchesPriority = !filters.priority || ticket.priority === filters.priority;
      const matchesStatus = !filters.status || ticket.status === filters.status;
      return matchesQuery && matchesPriority && matchesStatus;
    });
  }, [tickets, filters]);

  const assignedTickets = filtered.filter((ticket) => ticket.assigned_to === user?.id).slice(0, VISIBLE_TICKETS);
  const queueTickets = filtered.filter((ticket) => !ticket.assigned_to && ticket.status === 'open').slice(0, VISIBLE_TICKETS);

  function changeFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  async function handlePickUp(ticket) {
    setActionError('');
    setActionNotice('');
    setPickingUp(ticket.id);
    try {
      await ticketsApi.assignSelf(ticket.id);
      ticketsState.reload();
      assignedCountState.reload();
      openCountState.reload();
      setActionNotice(`#${ticket.ticket_number} is now assigned to you.`);
    } catch (apiError) {
      setActionError(apiError.response?.data?.error || `Could not pick up #${ticket.ticket_number}.`);
    } finally {
      setPickingUp(null);
    }
  }

  const hasFilters = Boolean(filters.search || filters.priority || filters.status);

  return (
    <Layout>
      <div className="page-shell">
        <PageHeader
          eyebrow="Agent workspace"
          title={`Welcome back, ${firstName}.`}
          description="Your queue, your customers, and the next best action—all in one place."
          actions={<Link to="/agent/queue" className="btn-primary">Open ticket queue</Link>}
        />

        <section aria-label="Queue summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(17rem,19rem)]">
          <MetricCard label="Assigned to me" value={metrics.assigned} hint="Active workload" icon="user" loading={loading} />
          <MetricCard label="Open queue" value={metrics.open} hint="Ready to pick up" icon="inbox" tone="info" loading={loading} />
          <MetricCard label="Urgent / SLA Breached" value={metrics.urgent} hint="Needs attention" icon="alert" tone="danger" loading={loading} />
          <MetricCard label="Resolved today" value={metrics.resolvedToday} hint="Since midnight" icon="check" tone="success" loading={loading} />

          <div className="card flex flex-col gap-2 p-3 sm:col-span-2 lg:col-span-4 xl:col-span-1">
            <div className="relative">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                aria-label="Search tickets"
                placeholder="Search tickets or customers…"
                value={filters.search}
                onChange={(event) => changeFilter('search', event.target.value)}
                className="input min-h-10 py-2 pl-9 pr-9 text-sm [&::-webkit-search-cancel-button]:hidden"
              />
              {filters.search && (
                <button
                  type="button"
                  onClick={() => changeFilter('search', '')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted transition hover:bg-muted hover:text-ink"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
                    <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select aria-label="Filter by priority" value={filters.priority} onChange={(event) => changeFilter('priority', event.target.value)} className="input min-h-10 py-2 text-sm">
                <option value="">All priorities</option>
                {PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_LABEL[priority]}</option>)}
              </select>
              <select aria-label="Filter by status" value={filters.status} onChange={(event) => changeFilter('status', event.target.value)} className="input min-h-10 py-2 text-sm">
                <option value="">All statuses</option>
                {STATUSES.map((status) => <option key={status} value={status}>{CARD_STATUS_LABEL[status]}</option>)}
              </select>
            </div>
          </div>
        </section>

        {(error || actionError || actionNotice) && (
          <div className="space-y-2">
            {error && <Alert title="Could not refresh the workspace" message={error} />}
            {actionError && <Alert message={actionError} />}
            {actionNotice && <Alert tone="success" message={actionNotice} />}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <TicketSection
            eyebrow="Your workload"
            title="Assigned to me"
            description={hasFilters ? 'Matching tickets assigned to you.' : 'Tickets waiting for your next reply.'}
            state={{ data: assignedTickets, loading, error }}
            empty="No assigned tickets match these filters."
            viewAllTo="/agent/queue?mine=true"
            onPickUp={handlePickUp}
            pickingUp={pickingUp}
          />
          <TicketSection
            eyebrow="Open queue"
            title="Available to pick up"
            description={hasFilters ? 'Matching unassigned tickets.' : 'Unassigned requests, newest first.'}
            state={{ data: queueTickets, loading, error }}
            empty="There are no unassigned open tickets."
            viewAllTo="/agent/queue"
            action="pickup"
            onPickUp={handlePickUp}
            pickingUp={pickingUp}
          />
        </div>
      </div>
    </Layout>
  );
}

function TicketSection({ title, eyebrow, description, state, empty, viewAllTo, action = 'view', onPickUp, pickingUp, borderless = true }) {
  const { data, loading, error } = state;

  return (
    <SectionCard
      eyebrow={eyebrow}
      title={title}
      description={description}
      className="flex h-full flex-col"
      bodyClassName="flex-1 p-4 sm:p-5"
      actions={
        <Link to={viewAllTo} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary transition hover:text-primary-hover">
          View all
          <Icon name="arrow" className="h-4 w-4" />
        </Link>
      }
    >
      {error && <Alert message={error} />}
      {loading && (
        <div className="min-h-[24rem] space-y-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="rounded-card border border-line p-4">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="mt-3 h-3 w-1/2" />
            </div>
          ))}
        </div>
      )}
      {!loading && !error && (
        data.length === 0 ? (
          <div className="flex min-h-[24rem] items-center justify-center">
            <EmptyState compact title={empty} />
          </div>
        ) : (
          <div className="flex min-h-[24rem] flex-col gap-3">
            {data.map((ticket) => (
              <TicketCard
                key={ticket.id}
                ticket={ticket}
                to={`/agent/tickets/${ticket.id}`}
                showCustomer
                action={action}
                onPickUp={action === 'pickup' ? onPickUp : undefined}
                pickupPending={action === 'pickup' && pickingUp === ticket.id}
                borderless={borderless}
              />
            ))}
          </div>
        )
      )}
    </SectionCard>
  );
}
