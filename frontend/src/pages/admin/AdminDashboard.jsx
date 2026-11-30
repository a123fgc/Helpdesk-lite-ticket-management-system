import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/common/PageHeader';
import SectionCard from '../../components/common/SectionCard';
import StatCard from '../../components/common/StatCard';
import Alert from '../../components/common/Alert';
import EmptyState from '../../components/common/EmptyState';
import { StatGridSkeleton, TableSkeleton } from '../../components/common/Skeleton';
import Avatar from '../../components/common/Avatar';
import { useAuth } from '../../context/AuthContext';
import CsatPanel from '../../components/surveys/CsatPanel';
import { adminApi } from '../../api/endpoints';
import { STATUSES, STATUS_LABEL } from '../../utils/constants';

const STATUS_BAR = {
  open: 'bg-primary',
  in_progress: 'bg-warning',
  waiting_on_customer: 'bg-info',
  resolved: 'bg-success',
  closed: 'bg-ink-muted',
};

export default function AdminDashboard() {
  const { user } = useAuth();
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    adminApi.metrics()
      .then((response) => setMetrics(response.data))
      .catch((apiError) => setError(apiError.response?.data?.error || 'Failed to load metrics'));
  }, []);

  const totalTickets = metrics?.tickets_by_status?.reduce((sum, row) => sum + row.n, 0) || 0;

  return (
    <Layout>
      <div className="page-shell">
        <PageHeader
          eyebrow="Administration"
          title="Workspace overview"
          description="A live view of support activity and team capacity."
          meta={
            <span className="inline-flex items-center gap-2 rounded-full border border-success/20 bg-success-soft px-3 py-1 text-xs font-semibold text-success">
              <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
              Operations snapshot
            </span>
          }
        />

        <SectionCard eyebrow="Your account" title="Administrator profile">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar size="lg" />
              <div className="min-w-0">
                <div className="truncate text-base font-semibold text-ink">{user?.full_name}</div>
                <div className="truncate text-sm text-ink-soft">{user?.email}</div>
                {user?.job_title && <div className="mt-0.5 text-xs text-ink-muted">{user.job_title}</div>}
              </div>
            </div>
            <Link to="/admin/settings" className="btn-soft self-start sm:self-auto">
              Edit profile
            </Link>
          </div>
        </SectionCard>

        {error && <Alert message={error} />}
        {!metrics && !error && (
          <>
            <StatGridSkeleton count={4} />
            <TableSkeleton rows={4} columns={4} />
          </>
        )}

        {metrics && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Avg. first response" value={`${metrics.avg_first_response_hours}h`} hint="Across responded tickets" tone="primary" icon="↗" />
              <StatCard label="SLA compliance" value={`${metrics.sla_compliance_pct}%`} hint="Tickets meeting current SLA" tone="info" icon="%" />
              <StatCard
                label="Customer satisfaction"
                value={metrics.satisfaction_count ? metrics.avg_satisfaction : '—'}
                hint={`${metrics.satisfaction_count} survey responses`}
                tone="warning"
                icon="★"
              />
              <StatCard label="Total tickets" value={totalTickets} hint="All ticket statuses" tone="success" icon="✓" />
            </div>

            <SectionCard eyebrow="Ticket health" title="Requests by status">
              <StatusBars rows={metrics.tickets_by_status} />
            </SectionCard>

            <CsatPanel />

            <SectionCard eyebrow="Team capacity" title="Agent workload" bodyClassName="">
              {metrics.workload_per_agent.length === 0 ? (
                <EmptyState title="No agents yet" />
              ) : (
                <>
                  <div className="hidden md:block">
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col">Agent</th>
                            <th scope="col">Active</th>
                            <th scope="col">Resolved / closed</th>
                            <th scope="col">Total assigned</th>
                          </tr>
                        </thead>
                        <tbody>
                          {metrics.workload_per_agent.map((agent) => (
                            <tr key={agent.id}>
                              <td className="font-medium text-ink">{agent.full_name}</td>
                              <td><span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">{agent.active}</span></td>
                              <td className="text-ink-soft">{agent.done}</td>
                              <td className="font-semibold text-ink">{agent.assigned}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <ul className="divide-y divide-line-soft md:hidden">
                    {metrics.workload_per_agent.map((agent) => (
                      <li key={agent.id} className="space-y-2 px-5 py-4 text-sm">
                        <div className="font-semibold text-ink">{agent.full_name}</div>
                        <dl className="grid grid-cols-3 gap-2 text-xs">
                          <div><dt className="text-ink-muted">Active</dt><dd className="mt-0.5 font-semibold text-primary">{agent.active}</dd></div>
                          <div><dt className="text-ink-muted">Done</dt><dd className="mt-0.5 font-semibold text-ink-soft">{agent.done}</dd></div>
                          <div><dt className="text-ink-muted">Assigned</dt><dd className="mt-0.5 font-semibold text-ink">{agent.assigned}</dd></div>
                        </dl>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </SectionCard>
          </>
        )}
      </div>
    </Layout>
  );
}

function StatusBars({ rows }) {
  const counts = Object.fromEntries(rows.map((row) => [row.status, row.n]));
  const total = rows.reduce((sum, row) => sum + row.n, 0) || 1;

  return (
    <div className="space-y-3">
      {STATUSES.map((status) => {
        const count = counts[status] || 0;
        const percent = Math.round((count / total) * 100);
        return (
          <div key={status} className="grid grid-cols-1 gap-2 sm:grid-cols-[9rem_1fr_5rem] sm:items-center sm:gap-4">
            <div className="text-sm font-medium text-ink-soft">{STATUS_LABEL[status]}</div>
            <div className="h-2.5 overflow-hidden rounded-full bg-muted">
              <div className={`h-full rounded-full transition-all ${STATUS_BAR[status]}`} style={{ width: `${percent}%` }} />
            </div>
            <div className="text-xs font-medium text-ink-muted sm:text-right">
              {count} <span className="text-ink-muted/70">({percent}%)</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
