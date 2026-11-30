import { useEffect, useMemo, useState } from 'react';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/common/PageHeader';
import SectionCard from '../../components/common/SectionCard';
import Alert from '../../components/common/Alert';
import AutoDismissAlert from '../../components/common/AutoDismissAlert';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import EmptyState from '../../components/common/EmptyState';
import { Select } from '../../components/common/Input';
import { TableSkeleton } from '../../components/common/Skeleton';
import { adminApi, categoriesApi } from '../../api/endpoints';

/**
 * Admin screen for agent ↔ category assignments.
 *
 * These assignments are exactly what the backend's round-robin uses to pick
 * the owner of a new ticket, so a change here takes effect on the next ticket
 * created for that category.
 */
export default function ManageAgentCategories() {
  const [agents, setAgents] = useState(null);
  const [categories, setCategories] = useState(null);
  const [assignments, setAssignments] = useState(null);
  const [agentId, setAgentId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(null);
  const [pendingRow, setPendingRow] = useState(null);

  function load() {
    setError('');
    Promise.all([
      adminApi.listAgents(),
      categoriesApi.list({ include_inactive: true }),
      adminApi.listAgentCategories(),
    ])
      .then(([agentsResult, categoriesResult, assignmentsResult]) => {
        setAgents(agentsResult.data);
        setCategories(categoriesResult.data);
        setAssignments(assignmentsResult.data);
        setAgentId((current) => current || (agentsResult.data[0] && agentsResult.data[0].id) || '');
      })
      .catch((apiError) => setError(apiError.response?.data?.error || 'Failed to load assignments'));
  }

  useEffect(load, []);

  const assignedForAgent = useMemo(() => {
    if (!assignments || !agentId) return new Set();
    return new Set(assignments.filter((assignment) => assignment.agent_id === agentId).map((assignment) => assignment.category_id));
  }, [assignments, agentId]);

  const allRows = assignments || [];
  const loading = !agents || !categories || !assignments;

  async function toggle(category) {
    const key = `${agentId}:${category.id}`;
    setBusy(key);
    setError('');
    setNotice('');
    try {
      if (assignedForAgent.has(category.id)) {
        await adminApi.removeAgentCategory(agentId, category.id);
        setNotice(`Removed ${category.name} from the selected agent.`);
      } else {
        await adminApi.assignAgentCategory(agentId, category.id);
        setNotice(`Assigned ${category.name} to the selected agent.`);
      }
      const response = await adminApi.listAgentCategories();
      setAssignments(response.data);
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Failed to update assignment');
    } finally {
      setBusy(null);
    }
  }

  async function removeRow(row) {
    const key = `${row.agent_id}:${row.category_id}`;
    setBusy(key);
    setError('');
    setNotice('');
    try {
      await adminApi.removeAgentCategory(row.agent_id, row.category_id);
      const response = await adminApi.listAgentCategories();
      setAssignments(response.data);
      setNotice(`Removed ${row.category_name} from ${row.agent_name}.`);
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Failed to remove assignment');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Layout>
      <div className="page-shell max-w-6xl">
        <PageHeader
          eyebrow="Administration"
          title="Agent categories"
          description="Choose which agents can receive tickets in each category. New tickets are handed out round-robin across the assigned agents."
        />

        {error && <Alert message={error} />}
        {notice && <AutoDismissAlert tone="success" message={notice} />}
        {loading && !error && (
          <div className="space-y-5">
            <TableSkeleton rows={4} columns={2} />
            <TableSkeleton rows={3} columns={4} />
          </div>
        )}

        {agents && agents.length === 0 && (
          <div className="card"><EmptyState title="No agents yet" message="Create an agent first, then assign categories." /></div>
        )}

        {agents && agents.length > 0 && categories && (
          <SectionCard
            eyebrow="Routing setup"
            title="Assign categories"
            description="Pick an agent, then choose the categories they should handle."
            actions={
              <div className="rounded-control bg-muted px-4 py-2 text-xs font-semibold text-ink-soft">
                {assignedForAgent.size} of {categories.length} assigned
              </div>
            }
          >
            <div className="space-y-5">
              <Select
                label="Agent"
                id="agent-select"
                className="max-w-xl"
                value={agentId}
                onChange={(event) => setAgentId(event.target.value)}
              >
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.full_name} ({agent.email}){agent.is_active ? '' : ' — disabled'}
                  </option>
                ))}
              </Select>

              {categories.length === 0 ? (
                <EmptyState compact title="No categories yet" message="Create a category first." />
              ) : (
                <ul className="divide-y divide-line-soft border-t border-line-soft">
                  {categories.map((category) => {
                    const isAssigned = assignedForAgent.has(category.id);
                    const key = `${agentId}:${category.id}`;
                    return (
                      <li key={category.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-ink">{category.name}</span>
                            <Badge tone={category.is_active ? 'resolved' : 'closed'}>{category.is_active ? 'Active' : 'Inactive'}</Badge>
                          </div>
                          {category.description && <p className="mt-1 text-sm text-ink-muted">{category.description}</p>}
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge tone={isAssigned ? 'resolved' : 'closed'}>{isAssigned ? 'Assigned' : 'Not assigned'}</Badge>
                          <Button
                            variant={isAssigned ? 'ghost' : 'primary'}
                            size="sm"
                            disabled={busy === key}
                            onClick={() => toggle(category)}
                          >
                            {busy === key ? 'Saving…' : isAssigned ? 'Remove' : 'Assign'}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </SectionCard>
        )}

        {assignments && (
          <SectionCard eyebrow="Routing map" title="Current assignments" description="All active agent-category routing assignments.">
            {allRows.length === 0 ? (
              <EmptyState compact title="No assignments yet" message="Assign an agent above to start round-robin routing." />
            ) : (
              <>
                <div className="hidden md:block">
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">Agent</th>
                          <th scope="col">Category</th>
                          <th scope="col">Agent status</th>
                          <th scope="col" className="text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {allRows.map((row) => (
                          <tr key={`${row.agent_id}:${row.category_id}`}>
                            <td>
                              <div className="font-medium text-ink">{row.agent_name}</div>
                              <div className="text-xs text-ink-muted">{row.agent_email}</div>
                            </td>
                            <td>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-ink-soft">{row.category_name}</span>
                                {!row.category_active && <Badge tone="closed">Inactive</Badge>}
                              </div>
                            </td>
                            <td><Badge tone={row.agent_active ? 'resolved' : 'closed'}>{row.agent_active ? 'Active' : 'Disabled'}</Badge></td>
                            <td className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={busy === `${row.agent_id}:${row.category_id}`}
                                onClick={() => setPendingRow(row)}
                              >
                                Remove
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <ul className="divide-y divide-line-soft md:hidden">
                  {allRows.map((row) => (
                    <li key={`${row.agent_id}:${row.category_id}`} className="space-y-3 px-1 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold text-ink">{row.agent_name}</div>
                          <div className="truncate text-xs text-ink-muted">{row.agent_email}</div>
                        </div>
                        <Badge tone={row.agent_active ? 'resolved' : 'closed'}>{row.agent_active ? 'Active' : 'Disabled'}</Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
                        <span>{row.category_name}</span>
                        {!row.category_active && <Badge tone="closed">Inactive</Badge>}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full"
                        disabled={busy === `${row.agent_id}:${row.category_id}`}
                        onClick={() => setPendingRow(row)}
                      >
                        Remove
                      </Button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </SectionCard>
        )}

        <ConfirmDialog
          open={Boolean(pendingRow)}
          title="Remove assignment?"
          description={`${pendingRow?.category_name || 'This category'} will no longer be routed to ${pendingRow?.agent_name || 'this agent'}.`}
          confirmLabel="Remove"
          onClose={() => setPendingRow(null)}
          onConfirm={() => {
            const row = pendingRow;
            setPendingRow(null);
            if (row) removeRow(row);
          }}
        />
      </div>
    </Layout>
  );
}
