import { useEffect, useState } from 'react';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/common/PageHeader';
import SectionCard from '../../components/common/SectionCard';
import Alert from '../../components/common/Alert';
import AutoDismissAlert from '../../components/common/AutoDismissAlert';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import Input from '../../components/common/Input';
import { TableSkeleton } from '../../components/common/Skeleton';
import { slaApi } from '../../api/endpoints';
import { PRIORITY_LABEL } from '../../utils/constants';

const ORDER = ['urgent', 'high', 'medium', 'low'];

export default function ManageSLAs() {
  const [rules, setRules] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(null);

  function load() {
    slaApi.list()
      .then((response) => setRules(response.data))
      .catch((apiError) => setError(apiError.response?.data?.error || 'Failed to load SLA rules'));
  }

  useEffect(load, []);

  function updateRule(priority, key, value) {
    setRules((current) => current.map((rule) => (rule.priority === priority ? { ...rule, [key]: Number(value) } : rule)));
  }

  async function save(rule) {
    setSaving(rule.priority);
    setError('');
    setNotice('');
    try {
      await slaApi.upsert({
        priority: rule.priority,
        response_minutes: rule.response_minutes,
        resolution_minutes: rule.resolution_minutes,
      });
      setNotice(`${PRIORITY_LABEL[rule.priority] || rule.priority} SLA saved.`);
      load();
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Failed to save SLA rule');
    } finally {
      setSaving(null);
    }
  }

  const sortedRules = rules ? rules.slice().sort((a, b) => ORDER.indexOf(a.priority) - ORDER.indexOf(b.priority)) : [];

  return (
    <Layout>
      <div className="page-shell max-w-5xl">
        <PageHeader
          eyebrow="Administration"
          title="SLA rules"
          description="Define response and resolution targets by priority. Times are measured in minutes from ticket creation."
        />

        {error && <Alert message={error} />}
        {notice && <AutoDismissAlert tone="success" message={notice} />}
        {!rules && <TableSkeleton rows={4} columns={4} />}

        {rules && (
          <SectionCard eyebrow="Targets" title="Rules by priority" description="Minimum value for each target is 1 minute.">
            <div className="hidden md:block">
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Priority</th>
                      <th scope="col">Response (min)</th>
                      <th scope="col">Resolution (min)</th>
                      <th scope="col" className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedRules.map((rule) => (
                      <tr key={rule.priority}>
                        <td><Badge tone={rule.priority}>{PRIORITY_LABEL[rule.priority] || rule.priority}</Badge></td>
                        <td>
                          <Input
                            aria-label={`${rule.priority} response minutes`}
                            type="number"
                            min={1}
                            className="max-w-40"
                            value={rule.response_minutes}
                            onChange={(event) => updateRule(rule.priority, 'response_minutes', event.target.value)}
                          />
                        </td>
                        <td>
                          <Input
                            aria-label={`${rule.priority} resolution minutes`}
                            type="number"
                            min={1}
                            className="max-w-40"
                            value={rule.resolution_minutes}
                            onChange={(event) => updateRule(rule.priority, 'resolution_minutes', event.target.value)}
                          />
                        </td>
                        <td className="text-right">
                          <Button size="sm" loading={saving === rule.priority} onClick={() => save(rule)}>Save</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <ul className="divide-y divide-line-soft md:hidden">
              {sortedRules.map((rule) => (
                <li key={rule.priority} className="space-y-4 py-4">
                  <Badge tone={rule.priority}>{PRIORITY_LABEL[rule.priority] || rule.priority}</Badge>
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Response (min)"
                      aria-label={`${rule.priority} response minutes`}
                      type="number"
                      min={1}
                      value={rule.response_minutes}
                      onChange={(event) => updateRule(rule.priority, 'response_minutes', event.target.value)}
                    />
                    <Input
                      label="Resolution (min)"
                      aria-label={`${rule.priority} resolution minutes`}
                      type="number"
                      min={1}
                      value={rule.resolution_minutes}
                      onChange={(event) => updateRule(rule.priority, 'resolution_minutes', event.target.value)}
                    />
                  </div>
                  <Button className="w-full" loading={saving === rule.priority} onClick={() => save(rule)}>Save rule</Button>
                </li>
              ))}
            </ul>
          </SectionCard>
        )}
      </div>
    </Layout>
  );
}
