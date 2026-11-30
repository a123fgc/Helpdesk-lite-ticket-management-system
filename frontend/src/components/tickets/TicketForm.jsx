import { useEffect, useState } from 'react';
import { categoriesApi } from '../../api/endpoints';
import Input, { Select, Textarea } from '../common/Input';
import Button from '../common/Button';
import Alert from '../common/Alert';
import { PRIORITIES, PRIORITY_LABEL } from '../../utils/constants';

const ALLOWED_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'gif', 'webp'];
const MAX_FILE_SIZE = 5 * 1024 * 1024;

export default function TicketForm({ initialValue, onSubmit, busy = false, error }) {
  const [categories, setCategories] = useState([]);
  const [categoryLoading, setCategoryLoading] = useState(true);
  const [categoryError, setCategoryError] = useState('');
  const [categoryRetry, setCategoryRetry] = useState(0);
  const [form, setForm] = useState({
    subject: '',
    description: '',
    category_id: '',
    priority: 'medium',
    ...(initialValue || {}),
  });
  const [files, setFiles] = useState([]);
  const [fileError, setFileError] = useState('');

  useEffect(() => {
    let active = true;
    setCategoryLoading(true);
    setCategoryError('');
    categoriesApi.list()
      .then((response) => {
        if (!active) return;
        setCategories(response.data);
        if (response.data[0]) {
          setForm((current) => (current.category_id ? current : { ...current, category_id: response.data[0].id }));
        }
      })
      .catch(() => {
        if (active) setCategoryError('Could not load support categories. Refresh the page to try again.');
      })
      .finally(() => {
        if (active) setCategoryLoading(false);
      });
    return () => { active = false; };
  }, [categoryRetry]);

  function onFile(event) {
    const selected = Array.from(event.target.files || []);
    const invalid = selected.some((file) => {
      const extension = file.name.split('.').pop().toLowerCase();
      return !ALLOWED_EXTENSIONS.includes(extension) || file.size > MAX_FILE_SIZE;
    });

    if (selected.length > 2) {
      setFileError('Choose no more than two attachments.');
      setFiles([]);
    } else if (invalid) {
      setFileError('Use PDF, JPEG, PNG, GIF, or WebP files up to 5 MB each.');
      setFiles([]);
    } else {
      setFileError('');
      setFiles(selected);
    }

    event.target.value = '';
  }

  function removeFile(fileToRemove) {
    setFiles((current) => current.filter((file) => file !== fileToRemove));
    setFileError('');
  }

  function submit(event) {
    event.preventDefault();
    if (categoryLoading || !categories.length) return;
    const formData = new FormData();
    Object.entries(form).forEach(([key, value]) => formData.append(key, value));
    files.forEach((file) => formData.append('attachments', file));
    onSubmit(formData, files);
  }

  return (
    <form onSubmit={submit} className="card space-y-6 p-5 sm:p-7">
      {error && <Alert message={error} />}

      <Input
        label="Subject"
        name="subject"
        required
        maxLength={255}
        placeholder="Briefly describe what you need help with"
        value={form.subject}
        onChange={(event) => setForm({ ...form, subject: event.target.value })}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          label="Category"
          name="category_id"
          required
          disabled={categoryLoading || !categories.length}
          value={form.category_id}
          onChange={(event) => setForm({ ...form, category_id: event.target.value })}
        >
          {categoryLoading && <option value="">Loading categories…</option>}
          {!categoryLoading && !categories.length && <option value="">No categories available</option>}
          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </Select>
        <Select
          label="Priority"
          name="priority"
          value={form.priority}
          onChange={(event) => setForm({ ...form, priority: event.target.value })}
        >
          {PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_LABEL[priority]}</option>)}
        </Select>
      </div>

      {categoryError && (
        <Alert message={categoryError}>
          <button
            type="button"
            className="mt-1 font-semibold underline"
            onClick={() => setCategoryRetry((attempt) => attempt + 1)}
          >
            Retry
          </button>
        </Alert>
      )}
      {!categoryLoading && !categoryError && !categories.length && (
        <Alert tone="info" message="No support categories are available right now. Please contact the support team." />
      )}

      <Textarea
        label="Description"
        name="description"
        required
        rows={6}
        placeholder="Include what happened, what you expected, and any steps you have already tried."
        value={form.description}
        onChange={(event) => setForm({ ...form, description: event.target.value })}
      />

      <div>
        <label htmlFor="ticket-attachments" className="label">
          Attachments <span className="font-normal text-ink-muted">(PDF or image · up to 2 files · 5 MB each)</span>
        </label>
        <input
          id="ticket-attachments"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.gif,.webp,application/pdf,image/jpeg,image/png,image/gif,image/webp"
          multiple
          onChange={onFile}
          aria-describedby="ticket-attachments-hint"
          className="block w-full cursor-pointer rounded-control border border-dashed border-line bg-muted px-4 py-4 text-sm text-ink-soft transition hover:border-primary/40 hover:bg-primary-soft/40 file:mr-4 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-2 file:text-xs file:font-semibold file:text-primary"
        />
        <p id="ticket-attachments-hint" className="field-hint">Optional. Add screenshots or documents that help explain the issue.</p>
        {fileError && <Alert message={fileError} className="mt-3" />}
        {files.length > 0 && (
          <ul className="mt-3 space-y-2">
            {files.map((file) => (
              <li key={`${file.name}-${file.lastModified}`} className="flex items-center justify-between gap-3 rounded-control border border-line px-3 py-2 text-xs">
                <span className="min-w-0 truncate text-ink-soft">
                  {file.name} <span className="text-ink-muted">({Math.max(1, Math.round(file.size / 1024))} KB)</span>
                </span>
                <button type="button" className="shrink-0 font-semibold text-ink-muted transition hover:text-danger" onClick={() => removeFile(file)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col-reverse justify-between gap-3 border-t border-line-soft pt-4 sm:flex-row sm:items-center">
        <span className="text-xs text-ink-muted">We’ll keep your request history in your account.</span>
        <Button type="submit" className="min-w-40" loading={busy} disabled={categoryLoading || !categories.length}>
          Create Ticket
        </Button>
      </div>
    </form>
  );
}
