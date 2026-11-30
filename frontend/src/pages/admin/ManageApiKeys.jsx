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

export default function ManageApiKeys() {
  const [keys, setKeys] = useState(null);
  const [name, setName] = useState('');
  const [created, setCreated] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const [pendingKey, setPendingKey] = useState(null);

  function load() {
    adminApi.listApiKeys()
      .then((response) => setKeys(response.data))
      .catch((apiError) => setError(apiError.response?.data?.error || 'Failed to load API keys'));
  }

  useEffect(load, []);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function onCreate(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setCreated(null);
    setCopied(false);
    try {
      const response = await adminApi.createApiKey(name.trim() || 'Untitled');
      setCreated(response.data.key);
      setName('');
      setNotice('API key created. Copy it now before leaving this page.');
      load();
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Failed to create API key');
    }
  }

  async function revoke(key) {
    setError('');
    setNotice('');
    try {
      await adminApi.revokeApiKey(key.id);
      setNotice(`${key.name} was revoked.`);
      load();
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Failed to revoke API key');
    }
  }

  async function copyKey() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Layout>
      <div className="page-shell max-w-6xl">
        <PageHeader
          eyebrow="Administration"
          title="API keys"
          description={
            <>
              Create and revoke keys for integrations such as Make.com. Send keys in the{' '}
              <code className="kbd">X-API-Key</code> header.
            </>
          }
        />

        {error && <Alert message={error} />}
        {notice && <AutoDismissAlert tone="success" message={notice} />}

        <SectionCard eyebrow="New key" title="Create API key">
          <form onSubmit={onCreate} className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <Input
              label="Key name"
              name="api_key_name"
              className="flex-1"
              placeholder="e.g. Make.com production"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <Button type="submit" className="sm:shrink-0">Create key</Button>
          </form>
        </SectionCard>

        {created && (
          <Alert
            tone="warning"
            title="Copy this key now"
            message="For security, the full key will not be shown again."
          >
            <div className="mt-4 space-y-3">
              <code className="block overflow-x-auto rounded-control border border-warning/25 bg-surface p-3 text-xs text-ink">{created}</code>
              <Button variant="ghost" size="sm" onClick={copyKey}>{copied ? 'Copied' : 'Copy key'}</Button>
            </div>
          </Alert>
        )}

        {!keys && <TableSkeleton rows={4} columns={5} />}

        {keys && keys.length === 0 && (
          <div className="card"><EmptyState title="No API keys yet" message="Create a key when you’re ready to connect an external integration." /></div>
        )}

        {keys && keys.length > 0 && (
          <SectionCard title="Existing keys" description={`${keys.length} key${keys.length === 1 ? '' : 's'} in this workspace.`} bodyClassName="">
            <div className="hidden md:block">
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Prefix</th>
                      <th scope="col">Last used</th>
                      <th scope="col">Status</th>
                      <th scope="col" className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {keys.map((key) => (
                      <tr key={key.id}>
                        <td className="font-medium text-ink">{key.name}</td>
                        <td className="font-mono text-xs text-ink-muted">{key.key_prefix}…</td>
                        <td className="whitespace-nowrap text-ink-muted">{key.last_used_at ? fmtDate(key.last_used_at) : 'Never'}</td>
                        <td><Badge tone={key.is_active ? 'resolved' : 'closed'}>{key.is_active ? 'Active' : 'Revoked'}</Badge></td>
                        <td className="text-right">
                          {key.is_active && <Button variant="danger" size="sm" onClick={() => setPendingKey(key)}>Revoke</Button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <ul className="divide-y divide-line-soft md:hidden">
              {keys.map((key) => (
                <li key={key.id} className="space-y-3 px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-ink">{key.name}</div>
                      <div className="font-mono text-xs text-ink-muted">{key.key_prefix}…</div>
                    </div>
                    <Badge tone={key.is_active ? 'resolved' : 'closed'}>{key.is_active ? 'Active' : 'Revoked'}</Badge>
                  </div>
                  <div className="text-xs text-ink-muted">Last used {key.last_used_at ? fmtDate(key.last_used_at) : 'never'}</div>
                  {key.is_active && <Button variant="danger" size="sm" className="w-full" onClick={() => setPendingKey(key)}>Revoke</Button>}
                </li>
              ))}
            </ul>
          </SectionCard>
        )}

        <ConfirmDialog
          open={Boolean(pendingKey)}
          title="Revoke API key?"
          description={`“${pendingKey?.name || 'This key'}” will stop working immediately. This cannot be undone.`}
          confirmLabel="Revoke key"
          onClose={() => setPendingKey(null)}
          onConfirm={() => {
            const key = pendingKey;
            setPendingKey(null);
            if (key) revoke(key);
          }}
        />
      </div>
    </Layout>
  );
}
