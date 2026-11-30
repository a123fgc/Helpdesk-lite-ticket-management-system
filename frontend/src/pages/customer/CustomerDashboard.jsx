import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/common/PageHeader';
import SectionCard from '../../components/common/SectionCard';
import StatCard from '../../components/common/StatCard';
import Alert from '../../components/common/Alert';
import EmptyState from '../../components/common/EmptyState';
import { Skeleton, StatGridSkeleton } from '../../components/common/Skeleton';
import TicketCard from '../../components/tickets/TicketCard';
import { ticketsApi } from '../../api/endpoints';
import { useTickets } from '../../hooks/useTickets';
import { useAuth } from '../../hooks/useAuth';

export default function CustomerDashboard() {
  const { user } = useAuth();
  const recent = useTickets({ limit: 5 });
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState('');

  useEffect(() => {
    ticketsApi.summary()
      .then((response) => setSummary(response.data))
      .catch((error) => setSummaryError(error.response?.data?.error || 'Could not load ticket summary'));
  }, []);

  const firstName = (user?.full_name || '').split(' ')[0] || 'there';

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
              <StatCard label="All requests" value={summary.total ?? 0} hint="Across your account" tone="primary" icon="All" />
              <StatCard label="Open" value={summary.by_status?.open || 0} hint="Waiting for resolution" tone="warning" icon="↗" />
              <StatCard label="Resolved" value={summary.by_status?.resolved || 0} hint="Recently completed" tone="success" icon="✓" />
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
            recent.data.length === 0 ? (
              <EmptyState
                title="Your support inbox is clear"
                message="When you create a request, you’ll find updates and replies here."
                action={<Link to="/customer/tickets/new" className="btn-primary">Create your first request</Link>}
              />
            ) : (
              <div className="space-y-3">
                {recent.data.map((ticket) => (
                  <TicketCard key={ticket.id} ticket={ticket} to={`/customer/tickets/${ticket.id}`} />
                ))}
              </div>
            )
          )}
        </SectionCard>
      </div>
    </Layout>
  );
}
