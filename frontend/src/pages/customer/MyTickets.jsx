import { useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/common/PageHeader';
import Alert from '../../components/common/Alert';
import Pagination from '../../components/common/Pagination';
import { TableSkeleton } from '../../components/common/Skeleton';
import TicketList from '../../components/tickets/TicketList';
import TicketFilters from '../../components/tickets/TicketFilters';
import { useTickets } from '../../hooks/useTickets';

const INITIAL_FILTERS = {
  status: '', priority: '', category_id: '', search: '', page: 1, limit: 10,
};

export default function MyTickets() {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const { data, page, limit, total, loading, error, reload } = useTickets(filters);
  const hasFilters = Boolean(filters.status || filters.priority || filters.category_id || filters.search);

  return (
    <Layout>
      <div className="page-shell">
        <PageHeader
          eyebrow="Support history"
          title="My tickets"
          description="Search and follow up on your support requests."
          actions={<Link to="/customer/tickets/new" className="btn-primary">Create a request</Link>}
        />

        <TicketFilters filters={filters} onChange={setFilters} onClear={() => setFilters(INITIAL_FILTERS)} />

        {error && (
          <Alert message={error}>
            <button type="button" className="mt-1 font-semibold underline" onClick={reload}>Try again</button>
          </Alert>
        )}
        {loading && <TableSkeleton rows={5} columns={4} />}

        {!loading && !error && data && (
          <>
            <div className="text-xs font-medium text-ink-muted">
              {total} {total === 1 ? 'request' : 'requests'} found
            </div>
            <TicketList
              tickets={data}
              basePath="/customer/tickets"
              emptyTitle={hasFilters ? 'No matching requests' : 'No requests yet'}
              emptyMessage={hasFilters
                ? 'Try a different search or remove one of the filters.'
                : 'When you contact support, your requests and replies will appear here.'}
              emptyAction={!hasFilters && <Link to="/customer/tickets/new" className="btn-primary">Create your first request</Link>}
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
