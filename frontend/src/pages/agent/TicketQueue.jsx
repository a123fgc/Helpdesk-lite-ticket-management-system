import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/common/PageHeader';
import Alert from '../../components/common/Alert';
import Pagination from '../../components/common/Pagination';
import { TableSkeleton } from '../../components/common/Skeleton';
import TicketList from '../../components/tickets/TicketList';
import TicketFilters from '../../components/tickets/TicketFilters';
import { useTickets } from '../../hooks/useTickets';

const INITIAL_FILTERS = {
  status: '', priority: '', category_id: '', assigned_to: '', mine: '', search: '', page: 1, limit: 10,
};

export default function TicketQueue() {
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => ({
    ...INITIAL_FILTERS,
    mine: searchParams.get('mine') === 'true' ? 'true' : '',
  }));
  const { data, page, limit, total, loading, error, reload } = useTickets(filters);

  return (
    <Layout>
      <div className="page-shell">
        <PageHeader
          eyebrow="Team operations"
          title="Ticket queue"
          description="Prioritize, filter, and take ownership of customer requests."
        />

        <TicketFilters
          filters={filters}
          onChange={setFilters}
          onClear={() => setFilters(INITIAL_FILTERS)}
          showAssignee
          showMine
        />

        {error && (
          <Alert message={error}>
            <button type="button" className="mt-1 font-semibold underline" onClick={reload}>Try again</button>
          </Alert>
        )}
        {loading && <TableSkeleton rows={5} columns={5} />}

        {!loading && !error && data && (
          <>
            <div className="text-xs font-medium text-ink-muted">
              {total} {total === 1 ? 'ticket' : 'tickets'} in this view
            </div>
            <TicketList
              tickets={data}
              basePath="/agent/tickets"
              showCustomer
              showAssignee
              emptyTitle="No tickets in this view"
              emptyMessage="Try changing the filters or check back later."
            />
            <div className="flex justify-end">
              <Pagination
                page={page} limit={limit} total={total}
                onChange={(nextPage) => setFilters((current) => ({ ...current, page: nextPage }))}
              />
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}
