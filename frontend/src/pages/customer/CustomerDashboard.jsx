import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/common/PageHeader';
import SectionCard from '../../components/common/SectionCard';
import StatCard from '../../components/common/StatCard';
import Icon from '../../components/common/Icon';
import Alert from '../../components/common/Alert';
import EmptyState from '../../components/common/EmptyState';
import { Skeleton, StatGridSkeleton } from '../../components/common/Skeleton';
import CustomerRequestCard from '../../components/tickets/CustomerRequestCard';
import { ticketsApi } from '../../api/endpoints';
import { useTickets } from '../../hooks/useTickets';
import { useAuth } from '../../hooks/useAuth';
import { fmtCustomerName, fmtRequestSubject } from '../../utils/format';

const VISIBLE_REQUESTS = 5;

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'resolved', label: 'Resolved' },
];

export default function CustomerDashboard() {
  const { user } = useAuth();
  const recent = useTickets({ limit: 100 });
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState('');
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    ticketsApi.summary()
      .then((response) => setSummary(response.data))
      .catch((error) => setSummaryError(error.response?.data?.error || 'Could not load ticket summary'));
  }, []);

  const firstName = fmtCustomerName(user?.full_name).split(' ')[0] || 'there';
  const tickets = recent.data || [];

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tickets.filter((ticket) => {
      const matchesTab = activeTab === 'all' || ticket.status === activeTab;
      const matchesSearch = !query
        || fmtRequestSubject(ticket.subject, ticket.ticket_number).toLowerCase().includes(query)
        || String(ticket.ticket_number).includes(query)
        || (ticket.category_name || '').toLowerCase().includes(query);
      return matchesTab && matchesSearch;
    });
  }, [tickets, activeTab, search]);

  function tabCount(key) {
    if (key === 'all') return summary?.total ?? 0;
    return summary?.by_status?.[key] ?? 0;
  }

  function clearFilters() {
    setActiveTab('all');
    setSearch('');
  }

  return (
    <Layout>
      <div className="page-shell">
        <PageHeader
          eyebrow="Customer workspace"
          title={`Good to see you, ${firstName}.`}
          description="Keep track of your requests and pick up the conversation whenever you need."
          actions={[
            <Link key="create" to="/customer/tickets/new" className="btn-primary">Create a request</Link>,
            <Link key="all" to="/customer/tickets" className="btn-ghost">View all tickets</Link>,
          ]}
        />

        {summaryError && <Alert message={summaryError} />}

        <section aria-label="Ticket summary">
          {!summary && !summaryError ? (
            <StatGridSkeleton count={3} />
          ) : summary ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <StatCard label="All requests" value={summary.total ?? 0} hint="Across your account" tone="primary" icon={<Icon name="inbox" className="h-5 w-5" />} />
              <StatCard label="Open" value={summary.by_status?.open || 0} hint="Waiting for resolution" tone="warning" icon={<Icon name="clock" className="h-5 w-5" />} />
              <StatCard label="Resolved" value={summary.by_status?.resolved || 0} hint="Recently completed" tone="success" icon={<Icon name="check" className="h-5 w-5" />} />
            </div>
          ) : null}
        </section>

        <SectionCard
          eyebrow="Your activity"
          title="Recent requests"
          description="Latest updates from your support conversations."
          actions={<Link to="/customer/tickets" className="text-sm font-semibold text-primary transition hover:text-primary-hover">Browse all tickets</Link>}
        >
          {recent.error && <Alert message={recent.error} />}
          {recent.loading && (
            <div className="space-y-3">
              {[0, 1, 2].map((item) => (
                <div key={item} className="rounded-card border border-line p-4">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="mt-3 h-3 w-1/2" />
                </div>
              ))}
            </div>
          )}
          {!recent.loading && !recent.error && recent.data && (
            <>
              <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-1 rounded-xl bg-muted p-1" role="tablist" aria-label="Filter recent requests">
                  {TABS.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab.key}
                      onClick={() => setActiveTab(tab.key)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activeTab === tab.key
                          ? 'bg-surface text-primary shadow-sm'
                          : 'text-ink-muted hover:bg-surface/70 hover:text-ink'
                      }`}
                    >
                      {tab.label}
                      <span className={activeTab === tab.key ? 'text-primary/70' : 'text-ink-muted/70'}>({tabCount(tab.key)})</span>
                    </button>
                  ))}
                </div>
                <div className="relative lg:w-64">
                  <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                  <input
                    type="search"
                    aria-label="Search your requests"
                    placeholder="Search your requests..."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="input min-h-9 py-1.5 pl-9 text-sm [&::-webkit-search-cancel-button]:hidden"
                  />
                </div>
              </div>

              {tickets.length === 0 ? (
                <EmptyState
                  title="Your support inbox is clear"
                  message="When you create a request, you’ll find updates and replies here."
                  action={<Link to="/customer/tickets/new" className="btn-primary">Create your first request</Link>}
                />
              ) : filtered.length === 0 ? (
                <EmptyState
                  compact
                  title="No requests match this view"
                  message="Try another tab or a different search term."
                  action={<button type="button" onClick={clearFilters} className="btn-soft">Clear filters</button>}
                />
              ) : (
                <div className="space-y-3">
                  {filtered.slice(0, VISIBLE_REQUESTS).map((ticket) => (
                    <CustomerRequestCard
                      key={ticket.id}
                      ticket={ticket}
                      to={`/customer/tickets/${ticket.id}`}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </SectionCard>
      </div>
    </Layout>
  );
}
