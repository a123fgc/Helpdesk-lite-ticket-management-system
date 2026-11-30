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
import { categoriesApi } from '../../api/endpoints';

const EMPTY_FORM = { name: '', description: '' };

export default function ManageCategories() {
  const [categories, setCategories] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingCategory, setPendingCategory] = useState(null);

  function load() {
    categoriesApi.list({ include_inactive: true })
      .then((response) => setCategories(response.data))
      .catch((apiError) => setError(apiError.response?.data?.error || 'Failed to load categories'));
  }

  useEffect(load, []);

  async function onCreate(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await categoriesApi.create(form);
      setForm(EMPTY_FORM);
      setShow(false);
      setNotice('Category created.');
      load();
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Failed to create category');
    } finally {
      setBusy(false);
    }
  }

  async function toggle(category) {
    setError('');
    setNotice('');
    try {
      await categoriesApi.update(category.id, { is_active: !category.is_active });
      setNotice(category.is_active ? `${category.name} was deactivated.` : `${category.name} was activated.`);
      load();
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Failed to update category');
    }
  }

  return (
    <Layout>
      <div className="page-shell max-w-5xl">
        <PageHeader
          eyebrow="Administration"
          title="Categories"
          description="Organize tickets by category so routing, reporting, and support workflows stay clear."
          actions={
            <Button variant={show ? 'ghost' : 'primary'} onClick={() => setShow((current) => !current)}>
              {show ? 'Cancel' : 'New category'}
            </Button>
          }
        />

        {error && <Alert message={error} />}
        {notice && <AutoDismissAlert tone="success" message={notice} />}

        {show && (
          <SectionCard eyebrow="New category" title="Create category" description="Add a category customers can choose when submitting a request.">
            <form onSubmit={onCreate} className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Name"
                  name="name"
                  required
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
                <Input
                  label="Description"
                  name="description"
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                />
              </div>
              <div className="flex justify-end border-t border-line-soft pt-4">
                <Button type="submit" loading={busy}>Create category</Button>
              </div>
            </form>
          </SectionCard>
        )}

        {!categories && <TableSkeleton rows={4} columns={4} />}

        {categories && categories.length === 0 && (
          <div className="card"><EmptyState title="No categories yet" message="Create a category to help customers route their requests." /></div>
        )}

        {categories && categories.length > 0 && (
          <SectionCard title="All categories" description={`${categories.length} categor${categories.length === 1 ? 'y' : 'ies'} configured.`} bodyClassName="">
            <div className="hidden md:block">
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Description</th>
                      <th scope="col">Status</th>
                      <th scope="col" className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((category) => (
                      <tr key={category.id}>
                        <td className="font-medium text-ink">{category.name}</td>
                        <td className="text-ink-soft">{category.description || '—'}</td>
                        <td><Badge tone={category.is_active ? 'resolved' : 'closed'}>{category.is_active ? 'Active' : 'Inactive'}</Badge></td>
                        <td className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => (category.is_active ? setPendingCategory(category) : toggle(category))}
                          >
                            {category.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <ul className="divide-y divide-line-soft md:hidden">
              {categories.map((category) => (
                <li key={category.id} className="space-y-3 px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-ink">{category.name}</div>
                      <div className="text-xs text-ink-muted">{category.description || 'No description'}</div>
                    </div>
                    <Badge tone={category.is_active ? 'resolved' : 'closed'}>{category.is_active ? 'Active' : 'Inactive'}</Badge>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full"
                    onClick={() => (category.is_active ? setPendingCategory(category) : toggle(category))}
                  >
                    {category.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                </li>
              ))}
            </ul>
          </SectionCard>
        )}

        <ConfirmDialog
          open={Boolean(pendingCategory)}
          title="Deactivate category?"
          description={`${pendingCategory?.name || 'This category'} will no longer be available for new tickets. Existing tickets keep their category.`}
          confirmLabel="Deactivate"
          onClose={() => setPendingCategory(null)}
          onConfirm={() => {
            const category = pendingCategory;
            setPendingCategory(null);
            if (category) toggle(category);
          }}
        />
      </div>
    </Layout>
  );
}
