import { useEffect, useState } from 'react';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/common/PageHeader';
import FilterBar from '../../components/common/FilterBar';
import SectionCard from '../../components/common/SectionCard';
import Alert from '../../components/common/Alert';
import Badge from '../../components/common/Badge';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import JsonDetails from '../../components/common/JsonDetails';
import { TableSkeleton } from '../../components/common/Skeleton';
import Input from '../../components/common/Input';
import { auditApi } from '../../api/endpoints';
import { fmtDate } from '../../utils/format';
import { AUDIT_ACTIONS, AUDIT_ACTION_LABEL } from '../../utils/constants';

const INITIAL_FILTERS = { action: '', ticket_id: '', from: '', to: '', page: 1, limit: 25 };

function formatValue(value) {
  if (value === undefined || value === null || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function ChangeSummary({ item }) {
  const from = formatValue(item.old_value);
  const to = formatValue(item.new_value);
  const hasChange = from !== '—' || to !== '—';

  if (!hasChange) return <span className="text-ink-muted">—</span>;

  return (
    <div className="space-y-2">
      <div className="text-xs leading-6 text-ink-soft">
        {from !== '—' && <span>From <span className="font-semibold">{from}</span> </span>}
        {to !== '—' && <span>to <span className="font-semibold">{to}</span></span>}
      </div>
      <JsonDetails
        label="Technical details"
        value={{ old_value: item.old_value ?? null, new_value: item.new_value ?? null }}
      />
    </div>
  );
}

export default function AuditLog() {
  const [list, setList] = useState(null);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [error, setError] = useState('');

  useEffect(() => {
    setList(null);
    setError('');
    auditApi.list(filters)
      .then((response) => setList(response.data))
      .catch((apiError) => setError(apiError.response?.data?.error || 'Failed to load audit log'));
  }, [JSON.stringify(filters)]); // eslint-disable-line

  function change(key, value) {
    setFilters((current) => ({ ...current, [key]: value, page: key === 'page' ? value : 1 }));
  }

  const activeCount = [filters.action, filters.ticket_id, filters.from, filters.to].filter(Boolean).length;

  return (
    <Layout>
      <div className="page-shell max-w-7xl">
        <PageHeader
          eyebrow="Administration"
          title="Audit log"
          description="Review important ticket and system activity for accountability and troubleshooting."
        />

        <FilterBar title="Audit filters" activeCount={activeCount} onClear={() => setFilters(INITIAL_FILTERS)}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <label htmlFor="audit-action" className="label">Action</label>
              <select id="audit-action" className="input" value={filters.action} onChange={(event) => change('action', event.target.value)}>
                <option value="">All actions</option>
                {AUDIT_ACTIONS.map((action) => <option key={action} value={action}>{AUDIT_ACTION_LABEL[action] || action}</option>)}
              </select>
            </div>
            <Input
              label="Ticket ID"
              name="ticket_id"
              placeholder="Ticket UUID"
              value={filters.ticket_id}
              onChange={(event) => change('ticket_id', event.target.value)}
            />
            <Input label="From" name="from" type="datetime-local" value={filters.from} onChange={(event) => change('from', event.target.value)} />
            <Input label="To" name="to" type="datetime-local" value={filters.to} onChange={(event) => change('to', event.target.value)} />
          </div>
        </FilterBar>

        {error && <Alert message={error} />}
        {!list && <TableSkeleton rows={6} columns={5} />}

        {list && list.data.length === 0 && (
          <div className="card"><EmptyState title="No audit entries" message="Try adjusting filters or check back after ticket activity occurs." /></div>
        )}

        {list && list.data.length > 0 && (
          <SectionCard title="Activity" description={`${list.total} entr${list.total === 1 ? 'y' : 'ies'} matching this view.`} bodyClassName="">
            <div className="hidden md:block">
              <div className="table-wrap">
                <table className="data-table min-w-[980px]">
                  <thead>
                    <tr>
                      <th scope="col">When</th>
                      <th scope="col">Action</th>
                      <th scope="col">Ticket</th>
                      <th scope="col">Actor</th>
                      <th scope="col">Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.map((item) => (
                      <tr key={item.id}>
                        <td className="whitespace-nowrap text-ink-muted">{fmtDate(item.created_at)}</td>
                        <td><Badge tone="info">{AUDIT_ACTION_LABEL[item.action] || item.action}</Badge></td>
                        <td className="font-medium text-ink-soft">{item.ticket_number ? `#${item.ticket_number}` : '—'}</td>
                        <td className="text-ink-soft">
                          {item.actor_name || <span className="text-ink-muted">system</span>}
                          {item.actor_role && <span className="ml-1 text-xs text-ink-muted">({item.actor_role})</span>}
                        </td>
                        <td className="max-w-md"><ChangeSummary item={item} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <ul className="divide-y divide-line-soft md:hidden">
              {list.data.map((item) => (
                <li key={item.id} className="space-y-3 px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <Badge tone="info">{AUDIT_ACTION_LABEL[item.action] || item.action}</Badge>
                    <time dateTime={item.created_at} className="text-xs text-ink-muted">{fmtDate(item.created_at)}</time>
                  </div>
                  <div className="text-xs text-ink-muted">
                    Ticket {item.ticket_number ? `#${item.ticket_number}` : '—'} · {item.actor_name || 'system'}
                  </div>
                  <ChangeSummary item={item} />
                </li>
              ))}
            </ul>

            <div className="border-t border-line-soft p-4 sm:p-5">
              <Pagination page={list.page} limit={list.limit} total={list.total} onChange={(page) => change('page', page)} />
            </div>
          </SectionCard>
        )}
      </div>
    </Layout>
  );
}
