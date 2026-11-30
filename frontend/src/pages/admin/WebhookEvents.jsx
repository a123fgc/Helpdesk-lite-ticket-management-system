import { useEffect, useState } from 'react';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/common/PageHeader';
import FilterBar from '../../components/common/FilterBar';
import SectionCard from '../../components/common/SectionCard';
import Alert from '../../components/common/Alert';
import Badge from '../../components/common/Badge';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import JsonDetails from '../../components/common/JsonDetails';
import { TableSkeleton } from '../../components/common/Skeleton';
import { Select } from '../../components/common/Input';
import { webhooksApi } from '../../api/endpoints';
import { fmtDate } from '../../utils/format';
import { WEBHOOK_EVENT_TYPES, WEBHOOK_STATUS_LABEL } from '../../utils/constants';

const DELIVERY_STATUSES = ['', 'pending', 'delivered', 'failed'];
const INITIAL_FILTERS = { status: '', event_type: '', page: 1, limit: 20 };

function statusTone(status) {
  if (status === 'delivered') return 'success';
  if (status === 'pending') return 'warning';
  return 'danger';
}

function WebhookDetails({ event }) {
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
        <div><dt className="text-ink-muted">Event</dt><dd className="mt-0.5 font-medium text-ink-soft">{event.event_type}</dd></div>
        <div><dt className="text-ink-muted">Attempts</dt><dd className="mt-0.5 font-medium text-ink-soft">{event.attempts}</dd></div>
        <div><dt className="text-ink-muted">Next retry</dt><dd className="mt-0.5 font-medium text-ink-soft">{event.next_retry_at ? fmtDate(event.next_retry_at) : '—'}</dd></div>
        <div><dt className="text-ink-muted">Created</dt><dd className="mt-0.5 font-medium text-ink-soft">{fmtDate(event.created_at)}</dd></div>
      </dl>
      {event.last_error && <Alert tone="error" title="Last error" message={event.last_error} dismissible={false} />}
      <JsonDetails label="Payload" value={event.payload} />
    </div>
  );
}

export default function WebhookEvents() {
  const [list, setList] = useState(null);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const [expanded, setExpanded] = useState(null);

  function load() {
    setList(null);
    setError('');
    webhooksApi.list(filters)
      .then((response) => setList(response.data))
      .catch((apiError) => setError(apiError.response?.data?.error || 'Failed to load webhook events'));
  }

  useEffect(load, [JSON.stringify(filters)]); // eslint-disable-line

  function change(key, value) {
    setFilters((current) => ({ ...current, [key]: value, page: key === 'page' ? value : 1 }));
  }

  async function resend(event) {
    setBusy(event.id);
    setError('');
    try {
      await webhooksApi.resend(event.id);
      load();
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Failed to resend webhook');
    } finally {
      setBusy(null);
    }
  }

  const activeCount = [filters.status, filters.event_type].filter(Boolean).length;

  return (
    <Layout>
      <div className="page-shell max-w-7xl">
        <PageHeader
          eyebrow="Administration"
          title="Webhook events"
          description="Monitor outbound webhook delivery, inspect payloads, and resend events when needed."
        />

        <FilterBar title="Webhook filters" activeCount={activeCount} onClear={() => setFilters(INITIAL_FILTERS)}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-[220px_280px_1fr] xl:items-end">
            <Select label="Status" value={filters.status} onChange={(event) => change('status', event.target.value)}>
              {DELIVERY_STATUSES.map((status) => (
                <option key={status} value={status}>{status ? WEBHOOK_STATUS_LABEL[status] : 'All statuses'}</option>
              ))}
            </Select>
            <Select label="Event type" value={filters.event_type} onChange={(event) => change('event_type', event.target.value)}>
              <option value="">All event types</option>
              {WEBHOOK_EVENT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
            </Select>
            <div className="rounded-control bg-muted px-4 py-3 text-sm text-ink-muted xl:mb-0.5">
              Retries happen automatically with exponential backoff.
            </div>
          </div>
        </FilterBar>

        {error && <Alert message={error} />}
        {!list && <TableSkeleton rows={5} columns={7} />}

        {list && list.data.length === 0 && (
          <div className="card"><EmptyState title="No webhook events" message="Events will appear here when ticket actions trigger outbound webhooks." /></div>
        )}

        {list && list.data.length > 0 && (
          <SectionCard title="Delivery log" description={`${list.total} event${list.total === 1 ? '' : 's'} matching this view.`} bodyClassName="">
            <div className="hidden md:block">
              <div className="table-wrap">
                <table className="data-table min-w-[980px]">
                  <thead>
                    <tr>
                      <th scope="col">Event</th>
                      <th scope="col">Ticket</th>
                      <th scope="col">Status</th>
                      <th scope="col">Attempts</th>
                      <th scope="col">Next retry</th>
                      <th scope="col">Created</th>
                      <th scope="col" className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.map((event) => (
                      <WebhookRow
                        key={event.id}
                        event={event}
                        expanded={expanded === event.id}
                        onToggle={() => setExpanded(expanded === event.id ? null : event.id)}
                        busy={busy === event.id}
                        onResend={() => resend(event)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <ul className="divide-y divide-line-soft md:hidden">
              {list.data.map((event) => (
                <li key={event.id} className="space-y-3 px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      className="text-left text-sm font-semibold text-primary transition hover:text-primary-hover"
                      aria-expanded={expanded === event.id}
                      onClick={() => setExpanded(expanded === event.id ? null : event.id)}
                    >
                      {event.event_type}
                    </button>
                    <Badge tone={statusTone(event.status)}>{WEBHOOK_STATUS_LABEL[event.status] || event.status}</Badge>
                  </div>
                  <div className="text-xs text-ink-muted">
                    Ticket {event.ticket_id ? event.ticket_id.slice(0, 8) : '—'} · {event.attempts} attempt{event.attempts === 1 ? '' : 's'} · {fmtDate(event.created_at)}
                  </div>
                  {expanded === event.id && <WebhookDetails event={event} />}
                  <Button variant="ghost" size="sm" className="w-full" loading={busy === event.id} onClick={() => resend(event)}>Resend</Button>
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

function WebhookRow({ event, expanded, onToggle, busy, onResend }) {
  return (
    <>
      <tr>
        <td>
          <button
            type="button"
            className="font-semibold text-primary transition hover:text-primary-hover"
            aria-expanded={expanded}
            onClick={onToggle}
          >
            {event.event_type}
          </button>
        </td>
        <td className="font-mono text-xs text-ink-muted">{event.ticket_id ? event.ticket_id.slice(0, 8) : '—'}</td>
        <td><Badge tone={statusTone(event.status)}>{WEBHOOK_STATUS_LABEL[event.status] || event.status}</Badge></td>
        <td className="text-ink-soft">{event.attempts}</td>
        <td className="whitespace-nowrap text-ink-muted">{event.next_retry_at ? fmtDate(event.next_retry_at) : '—'}</td>
        <td className="whitespace-nowrap text-ink-muted">{fmtDate(event.created_at)}</td>
        <td className="text-right"><Button variant="ghost" size="sm" loading={busy} onClick={onResend}>Resend</Button></td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={7} className="bg-muted/60 px-5 py-4">
            <WebhookDetails event={event} />
          </td>
        </tr>
      )}
    </>
  );
}
