import { Link } from 'react-router-dom';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/common/PageHeader';
import SectionCard from '../../components/common/SectionCard';
import Alert from '../../components/common/Alert';
import EmptyState from '../../components/common/EmptyState';
import { Skeleton } from '../../components/common/Skeleton';
import TicketCard from '../../components/tickets/TicketCard';
import { useTickets } from '../../hooks/useTickets';
import { useAuth } from '../../hooks/useAuth';

export default function AgentDashboard() {
  const { user } = useAuth();
  const mine = useTickets({ mine: 'true', limit: 5 });
  const unassigned = useTickets({ status: 'open', unassigned: 'true', limit: 5 });
  const firstName = (user?.full_name || '').split(' ')[0] || 'there';

  return (
    <Layout>
      <div className="page-shell">
        <PageHeader
          eyebrow="Agent workspace"
          title={`Welcome back, ${firstName}.`}
          description="Your queue, your customers, and the next best action—all in one place."
          actions={<Link to="/agent/queue" className="btn-primary">Open ticket queue</Link>}
        />

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <TicketSection
            eyebrow="Your workload"
            title="Assigned to me"
            state={mine}
            empty="No tickets are assigned to you right now."
          />
          <TicketSection
            eyebrow="Open queue"
            title="Available to pick up"
            state={unassigned}
            empty="There are no unassigned open tickets."
          />
        </div>
      </div>
    </Layout>
  );
}

function TicketSection({ title, eyebrow, state, empty }) {
  const { data, loading, error } = state;

  return (
    <SectionCard eyebrow={eyebrow} title={title}>
      {error && <Alert message={error} />}
      {loading && (
        <div className="space-y-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="rounded-card border border-line p-4">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="mt-3 h-3 w-1/2" />
            </div>
          ))}
        </div>
      )}
      {!loading && !error && data && (
        data.length === 0 ? (
          <EmptyState compact title={empty} />
        ) : (
          <div className="space-y-3">
            {data.map((ticket) => (
              <TicketCard key={ticket.id} ticket={ticket} to={`/agent/tickets/${ticket.id}`} showCustomer />
            ))}
          </div>
        )
      )}
    </SectionCard>
  );
}
