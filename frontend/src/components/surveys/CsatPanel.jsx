import { useEffect, useState } from 'react';
import SectionCard from '../common/SectionCard';
import StatCard from '../common/StatCard';
import FilterBar from '../common/FilterBar';
import Pagination from '../common/Pagination';
import EmptyState from '../common/EmptyState';
import Alert from '../common/Alert';
import Input, { Select } from '../common/Input';
import { adminSurveyApi } from '../../api/endpoints';
import { getApiErrorMessage } from '../../api/axios';
import { fmtCustomerName, fmtDate } from '../../utils/format';

const EMPTY_FILTERS = { status: '', rating: '', search: '', date_from: '', date_to: '' };
const RATING_BAR = {
  1: 'bg-danger', 2: 'bg-danger/70', 3: 'bg-warning',
  4: 'bg-success/70', 5: 'bg-success',
};

function Stars({ value }) {
  if (!value) return <span className="text-ink-muted">—</span>;
  return (
    <span className="whitespace-nowrap text-warning" aria-label={`${value} out of 5 stars`}>
      {'★'.repeat(value)}<span className="text-ink-muted/40">{'★'.repeat(5 - value)}</span>
    </span>
  );
}

export default function CsatPanel() {
  const [analytics, setAnalytics] = useState(null);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    adminSurveyApi.analytics()
      .then(({ data }) => setAnalytics(data))
      .catch((apiError) => setError(getApiErrorMessage(apiError, 'Failed to load CSAT analytics')));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = Object.fromEntries(
      Object.entries(filters).filter(([, value]) => String(value).trim() !== '')
    );
    adminSurveyApi.list({ ...params, page })
      .then(({ data }) => {
        if (cancelled) return;
        setRows(data.data);
        setTotal(data.total);
      })
      .catch((apiError) => {
        if (!cancelled) setError(getApiErrorMessage(apiError, 'Failed to load survey responses'));
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [filters, page]);

  function updateFilter(key, value) {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  }

  const activeCount = Object.values(filters).filter((value) => String(value).trim() !== '').length;

  return (
    <>
      {error && <Alert message={error} />}

      <SectionCard eyebrow="Customer satisfaction" title="CSAT overview"
        description="Based on surveys submitted after tickets are resolved.">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Average rating" value={analytics ? analytics.average_rating.toFixed(2) : '—'}
            hint={`${analytics?.total_submitted ?? 0} submitted responses`} tone="warning" icon="★" />
          <StatCard label="Submitted surveys" value={analytics?.total_submitted ?? '—'}
            hint="Responses received" tone="success" icon="✓" />
          <StatCard label="Pending surveys" value={analytics?.pending ?? '—'}
            hint={`${analytics?.expired ?? 0} expired links`} tone="info" icon="◷" />
          <StatCard label="CSAT score" value={analytics ? `${analytics.csat_percentage}%` : '—'}
            hint="4- and 5-star responses" tone="primary" icon="%" />
        </div>

        {analytics && (
          <div className="mt-7 border-t border-line-soft pt-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">Rating distribution</h3>
              <span className="text-xs text-ink-muted">{analytics.total_submitted || 0} responses</span>
            </div>
            <div className="space-y-3">
              {analytics.distribution.map((item) => (
                <div key={item.rating} className="grid grid-cols-[3rem_1fr_4.5rem] items-center gap-3">
                  <span className="text-xs font-semibold text-ink-soft">{item.rating} ★</span>
                  <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                    <div className={`h-full rounded-full transition-all ${RATING_BAR[item.rating]}`}
                      style={{ width: `${item.percentage}%` }} />
                  </div>
                  <span className="text-right text-xs text-ink-muted">{item.count} ({item.percentage}%)</span>
                </div>
              ))}
            </div>

            {analytics.recent_feedback.length > 0 && (
              <div className="mt-7 border-t border-line-soft pt-6">
                <h3 className="mb-3 text-sm font-semibold text-ink">Latest customer feedback</h3>
                <ul className="space-y-3">
                  {analytics.recent_feedback.map((item) => (
                    <li key={item.id} className="rounded-lg border border-line-soft bg-muted/30 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                        <span className="font-semibold text-ink-soft">Ticket #{item.ticket_number} · {fmtCustomerName(item.customer_name)}</span>
                        <span>{fmtDate(item.submitted_at)}</span>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-ink-soft">“{item.feedback}”</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </SectionCard>

      <SectionCard eyebrow="Responses" title="Survey responses" bodyClassName="p-4 sm:p-5">
        <FilterBar activeCount={activeCount} onClear={() => { setPage(1); setFilters(EMPTY_FILTERS); }}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Select label="Status" value={filters.status} onChange={(e) => updateFilter('status', e.target.value)}>
              <option value="">All statuses</option>
              <option value="submitted">Submitted</option>
              <option value="pending">Pending</option>
              <option value="expired">Expired</option>
            </Select>
            <Select label="Rating" value={filters.rating} onChange={(e) => updateFilter('rating', e.target.value)}>
              <option value="">All ratings</option>
              {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} star{value > 1 ? 's' : ''}</option>)}
            </Select>
            <Input label="Search" placeholder="Ticket or customer" value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)} />
            <Input label="From date" type="date" value={filters.date_from}
              onChange={(e) => updateFilter('date_from', e.target.value)} />
            <Input label="To date" type="date" value={filters.date_to}
              onChange={(e) => updateFilter('date_to', e.target.value)} />
          </div>
        </FilterBar>

        <div className="mt-4">
          {loading ? (
            <p className="py-8 text-center text-sm text-ink-muted">Loading responses…</p>
          ) : rows.length === 0 ? (
            <EmptyState title="No survey responses found" description="Try adjusting your filters." />
          ) : (
            <>
              <div className="table-wrap hidden md:block">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Ticket</th>
                      <th scope="col">Customer</th>
                      <th scope="col">Rating</th>
                      <th scope="col">Feedback</th>
                      <th scope="col">Submitted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id}>
                        <td className="font-semibold text-ink">#{row.ticket_number}</td>
                        <td className="text-ink-soft">{fmtCustomerName(row.customer_name)}</td>
                        <td><Stars value={row.rating} /></td>
                        <td className="max-w-xs truncate text-ink-soft" title={row.feedback || ''}>
                          {row.feedback || <span className="text-ink-muted">—</span>}
                        </td>
                        <td className="text-xs text-ink-muted">{fmtDate(row.submitted_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="divide-y divide-line-soft md:hidden">
                {rows.map((row) => (
                  <li key={row.id} className="space-y-2 px-2 py-4 text-sm">
                    <div className="flex items-center justify-between font-semibold text-ink">
                      <span>Ticket #{row.ticket_number}</span>
                      <Stars value={row.rating} />
                    </div>
                    <div className="text-xs text-ink-muted">{fmtCustomerName(row.customer_name)} · {fmtDate(row.submitted_at)}</div>
                    {row.feedback && <p className="text-ink-soft">{row.feedback}</p>}
                  </li>
                ))}
              </ul>
              <div className="mt-5 border-t border-line-soft pt-4">
                <Pagination page={page} limit={20} total={total} onChange={setPage} />
              </div>
            </>
          )}
        </div>
      </SectionCard>
    </>
  );
}
