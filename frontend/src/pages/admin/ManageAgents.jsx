import { useEffect, useState } from 'react';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/common/PageHeader';
import SectionCard from '../../components/common/SectionCard';
import Alert from '../../components/common/Alert';
import AutoDismissAlert from '../../components/common/AutoDismissAlert';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import EmptyState from '../../components/common/EmptyState';
import Input from '../../components/common/Input';
import { TableSkeleton } from '../../components/common/Skeleton';
import { adminApi } from '../../api/endpoints';
import { fmtDate } from '../../utils/format';

const EMPTY_FORM = { full_name: '', email: '', password: '' };

export default function ManageAgents() {
  const [agents, setAgents] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [show, setShow] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [pendingAgent, setPendingAgent] = useState(null);

  function load() {
    adminApi.listAgents()
      .then((response) => setAgents(response.data))
      .catch((apiError) => setError(apiError.response?.data?.error || 'Failed to load agents'));
  }

  useEffect(load, []);

  async function onCreate(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminApi.createAgent(form);
      setForm(EMPTY_FORM);
      setShow(false);
      setNotice('Agent account created.');
      load();
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Failed to create agent');
    } finally {
      setBusy(false);
    }
  }

  async function toggle(agent) {
    setError('');
    setNotice('');
    try {
      await adminApi.setAgentActive(agent.id, !agent.is_active);
      setNotice(agent.is_active ? `${agent.full_name} was deactivated.` : `${agent.full_name} was activated.`);
      load();
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Failed to update agent');
    }
  }

  return (
    <Layout>
      <div className="page-shell max-w-6xl">
        <PageHeader
          eyebrow="Administration"
          title="Agents"
          description="Manage support agents, create accounts, and control access to the workspace."
          actions={
            <Button variant={show ? 'ghost' : 'primary'} onClick={() => setShow((current) => !current)}>
              {show ? 'Cancel' : 'New agent'}
            </Button>
          }
        />

        {error && <Alert message={error} />}
        {notice && <AutoDismissAlert tone="success" message={notice} />}

        {show && (
          <SectionCard eyebrow="New account" title="Create agent account" description="New agents can sign in immediately with the password you set.">
            <form onSubmit={onCreate} className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <Input
                  label="Full name"
                  name="full_name"
                  required
                  autoComplete="off"
                  value={form.full_name}
                  onChange={(event) => setForm({ ...form, full_name: event.target.value })}
                />
                <Input
                  label="Email"
                  name="email"
                  type="email"
                  required
                  autoComplete="off"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                />
                <Input
                  label="Password"
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={form.password}
                  onChange={(event) => setForm({ ...form, password: event.target.value })}
                />
              </div>
              <div className="flex justify-end border-t border-line-soft pt-4">
                <Button type="submit" loading={busy}>Create agent</Button>
              </div>
            </form>
          </SectionCard>
        )}

        {!agents && <TableSkeleton rows={4} columns={5} />}

        {agents && agents.length === 0 && (
          <div className="card"><EmptyState title="No agents yet" message="Create an agent account to start assigning tickets." /></div>
        )}

        {agents && agents.length > 0 && (
          <SectionCard title="All agents" description={`${agents.length} agent${agents.length === 1 ? '' : 's'} in this workspace.`} bodyClassName="">
            <div className="hidden md:block">
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Email</th>
                      <th scope="col">Status</th>
                      <th scope="col">Created</th>
                      <th scope="col" className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agents.map((agent) => (
                      <tr key={agent.id}>
                        <td className="font-medium text-ink">{agent.full_name}</td>
                        <td className="text-ink-soft">{agent.email}</td>
                        <td><Badge tone={agent.is_active ? 'resolved' : 'closed'}>{agent.is_active ? 'Active' : 'Disabled'}</Badge></td>
                        <td className="whitespace-nowrap text-ink-muted">{fmtDate(agent.created_at)}</td>
                        <td className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => (agent.is_active ? setPendingAgent(agent) : toggle(agent))}
                          >
                            {agent.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <ul className="divide-y divide-line-soft md:hidden">
              {agents.map((agent) => (
                <li key={agent.id} className="space-y-3 px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-ink">{agent.full_name}</div>
                      <div className="truncate text-xs text-ink-muted">{agent.email}</div>
                    </div>
                    <Badge tone={agent.is_active ? 'resolved' : 'closed'}>{agent.is_active ? 'Active' : 'Disabled'}</Badge>
                  </div>
                  <div className="text-xs text-ink-muted">Created {fmtDate(agent.created_at)}</div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full"
                    onClick={() => (agent.is_active ? setPendingAgent(agent) : toggle(agent))}
                  >
                    {agent.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                </li>
              ))}
            </ul>
          </SectionCard>
        )}

        <ConfirmDialog
          open={Boolean(pendingAgent)}
          title="Deactivate agent?"
          description={`${pendingAgent?.full_name || 'This agent'} will no longer be able to sign in or receive new tickets. You can activate the account again later.`}
          confirmLabel="Deactivate"
          onClose={() => setPendingAgent(null)}
          onConfirm={() => {
            const agent = pendingAgent;
            setPendingAgent(null);
            if (agent) toggle(agent);
          }}
        />
      </div>
    </Layout>
  );
}
