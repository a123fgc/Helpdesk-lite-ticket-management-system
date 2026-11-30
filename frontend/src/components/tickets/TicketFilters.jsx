import { useEffect, useState } from 'react';
import { categoriesApi, usersApi } from '../../api/endpoints';
import { STATUSES, PRIORITIES, STATUS_LABEL, PRIORITY_LABEL } from '../../utils/constants';
import { Select } from '../common/Input';
import FilterBar from '../common/FilterBar';

export default function TicketFilters({ filters, onChange, onClear, showAssignee = false, showMine = false }) {
  const [cats, setCats] = useState([]);
  const [agents, setAgents] = useState([]);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    categoriesApi.list()
      .then((response) => setCats(response.data))
      .catch(() => setLoadError('Could not load categories'));
    if (showAssignee) {
      usersApi.agents()
        .then((response) => setAgents(response.data))
        .catch(() => setLoadError('Could not load the agent list'));
    }
  }, [showAssignee]);

  function change(key, value) {
    onChange({ ...filters, [key]: value, page: key === 'page' ? value : 1 });
  }

  const activeCount = [
    filters.status,
    filters.priority,
    filters.category_id,
    filters.search,
    showAssignee ? filters.assigned_to : '',
    showMine ? filters.mine : '',
  ].filter(Boolean).length;

  return (
    <FilterBar title="Filter tickets" activeCount={activeCount} onClear={onClear}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
        <div className="relative sm:col-span-2 xl:col-span-1">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted">
            <circle cx="11" cy="11" r="7" /><path strokeLinecap="round" d="m16 16 4 4" />
          </svg>
          <input
            className="input pl-9"
            aria-label="Search tickets"
            placeholder="Search by subject or number"
            value={filters.search || ''}
            onChange={(event) => change('search', event.target.value)}
          />
        </div>
        <Select aria-label="Filter by status" value={filters.status || ''} onChange={(event) => change('status', event.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((status) => <option key={status} value={status}>{STATUS_LABEL[status]}</option>)}
        </Select>
        <Select aria-label="Filter by priority" value={filters.priority || ''} onChange={(event) => change('priority', event.target.value)}>
          <option value="">All priorities</option>
          {PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_LABEL[priority]}</option>)}
        </Select>
        <Select aria-label="Filter by category" value={filters.category_id || ''} onChange={(event) => change('category_id', event.target.value)}>
          <option value="">All categories</option>
          {cats.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </Select>
        {showAssignee && (
          <Select aria-label="Filter by assignee" value={filters.assigned_to || ''} onChange={(event) => change('assigned_to', event.target.value)}>
            <option value="">Any assignee</option>
            {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.full_name}</option>)}
          </Select>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-3">
        <div className="text-xs text-ink-muted">{loadError}</div>
        {showMine && (
          <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm font-medium text-ink-soft">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-line text-primary focus:ring-primary"
              checked={filters.mine === 'true'}
              onChange={(event) => change('mine', event.target.checked ? 'true' : '')}
            />
            Assigned to me
          </label>
        )}
      </div>
    </FilterBar>
  );
}
