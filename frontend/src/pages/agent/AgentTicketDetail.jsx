import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Layout from '../../components/layout/Layout';
import SectionCard from '../../components/common/SectionCard';
import Alert from '../../components/common/Alert';
import Spinner from '../../components/common/Spinner';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import { Select } from '../../components/common/Input';
import { DetailSkeleton } from '../../components/common/Skeleton';
import JsonDetails from '../../components/common/JsonDetails';
import TicketStatusBadge from '../../components/tickets/TicketStatusBadge';
import TicketThread from '../../components/tickets/TicketThread';
import { ticketsApi, messagesApi, notesApi, auditApi } from '../../api/endpoints';
import { useAuth } from '../../hooks/useAuth';
import { fmtDate } from '../../utils/format';
import { STATUS_LABEL, STATUSES, AUDIT_ACTION_LABEL } from '../../utils/constants';
import { downloadAttachment } from '../../utils/downloadAttachment';

function formatValue(value) {
  if (value === undefined || value === null || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export default function AgentTicketDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const requestVersion = useRef(0);
  const [ticket, setTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [notes, setNotes] = useState([]);
  const [audit, setAudit] = useState([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [relatedError, setRelatedError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async ({ silent = false } = {}) => {
    const request = ++requestVersion.current;
    if (!silent) setLoading(true);
    setError('');
    setRelatedError('');

    const results = await Promise.allSettled([
      ticketsApi.get(id),
      messagesApi.list(id),
      notesApi.list(id),
      auditApi.byTicket(id),
    ]);
    if (request !== requestVersion.current) return;

    if (results[0].status === 'fulfilled') {
      setTicket(results[0].value.data);
    } else {
      setTicket(null);
      setError(results[0].reason?.response?.data?.error || 'Could not load this ticket.');
    }

    const failures = [];
    if (results[1].status === 'fulfilled') setMessages(results[1].value.data);
    else failures.push('conversation');
    if (results[2].status === 'fulfilled') setNotes(results[2].value.data);
    else failures.push('internal notes');
    if (results[3].status === 'fulfilled') setAudit(results[3].value.data);
    else failures.push('audit trail');
    if (failures.length) {
      setRelatedError(`Could not load ${failures.join(', ')}. Refresh to try again.`);
    }
    if (!silent) setLoading(false);
  }, [id]);

  useEffect(() => {
    setTicket(null);
    load();
    return () => { requestVersion.current += 1; };
  }, [load]);

  async function assignSelf() {
    setBusy(true);
    setError('');
    try {
      await ticketsApi.assignSelf(id);
      await load({ silent: true });
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Could not assign this ticket.');
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(status) {
    if (status === ticket.status) return;
    setBusy(true);
    setError('');
    try {
      await ticketsApi.changeStatus(id, status);
      await load({ silent: true });
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Could not update the ticket status.');
    } finally {
      setBusy(false);
    }
  }

  async function sendReply(body) {
    await messagesApi.create(id, body);
    await load({ silent: true });
  }

  async function downloadFile(attachment) {
    setError('');
    try {
      await downloadAttachment(id, attachment);
    } catch {
      setError('Could not download attachment.');
    }
  }

  async function addNote(event) {
    event.preventDefault();
    if (!note.trim()) return;
    setBusy(true);
    setError('');
    try {
      await notesApi.create(id, note);
      setNote('');
      await load();
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Could not add the internal note.');
    } finally {
      setBusy(false);
    }
  }

  if (loading && !ticket) {
    return <Layout><DetailSkeleton /></Layout>;
  }
  if (error && !ticket) {
    return (
      <Layout>
        <Alert message={error}>
          <button type="button" className="btn-ghost mt-2" onClick={() => load()}>Try again</button>
        </Alert>
      </Layout>
    );
  }
  if (!ticket) return null;

  const isMine = ticket.assigned_to === user?.id;

  return (
    <Layout>
      <div className="mx-auto max-w-6xl space-y-5">
        <Link to="/agent/queue" className="inline-flex items-center gap-2 text-sm font-semibold text-ink-muted transition hover:text-primary">
          <span aria-hidden="true">←</span> Ticket queue
        </Link>

        {error && <Alert message={error} />}

        <SectionCard bodyClassName="space-y-5 p-5 sm:p-7">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Ticket #{ticket.ticket_number} <span className="mx-1">·</span> {ticket.category_name}
              </div>
              <h1 className="mt-2 break-words text-2xl font-semibold tracking-tight text-ink">{ticket.subject}</h1>
            </div>
            <TicketStatusBadge status={ticket.status} priority={ticket.priority} sla={ticket.sla_breached} />
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2 border-y border-line-soft py-3 text-xs text-ink-muted">
            <span>Customer: <strong className="font-semibold text-ink-soft">{ticket.created_by_name}</strong></span>
            <span>Created {fmtDate(ticket.created_at)}</span>
            <span>{ticket.assigned_to_name ? `Assigned to ${ticket.assigned_to_name}` : 'Unassigned'}</span>
          </div>

          <div>
            <div className="section-eyebrow">Customer description</div>
            <div className="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink-soft">{ticket.description}</div>
          </div>

          {ticket.attachments?.length > 0 && (
            <div className="border-t border-line-soft pt-4">
              <div className="section-eyebrow">Attachments</div>
              <ul className="mt-2 flex flex-wrap gap-2">
                {ticket.attachments.map((attachment) => (
                  <li key={attachment.id}>
                    <button
                      type="button"
                      onClick={() => downloadFile(attachment)}
                      className="inline-flex min-h-9 items-center gap-2 rounded-control border border-line bg-muted px-3 py-1.5 text-xs font-semibold text-primary transition hover:border-primary/30 hover:bg-primary-soft"
                    >
                      <span aria-hidden="true">↓</span>{attachment.original_name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </SectionCard>

        {relatedError && <Alert tone="warning" message={relatedError} />}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="order-2 space-y-5 lg:order-1 lg:col-span-2">
            <SectionCard eyebrow="Customer communication" title="Conversation" description="Replies here are visible to the customer.">
              <TicketThread
                messages={messages}
                onSend={sendReply}
                disabled={ticket.status === 'closed'}
                placeholder="Write a reply to the customer…"
                replyHint="This message will be visible to the customer."
              />
            </SectionCard>

            <SectionCard eyebrow="Private to your team" title="Internal notes" description="Customers cannot see these notes.">
              {notes.length === 0 ? (
                <EmptyState compact title="No internal notes" message="Add context for the next agent who handles this request." />
              ) : (
                <ul className="mb-4 space-y-3">
                  {notes.map((item) => (
                    <li key={item.id} className="rounded-card border border-warning/20 bg-warning-soft/60 p-4 text-sm">
                      <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                        <span className="font-semibold text-ink-soft">{item.author_name}</span>
                        <span aria-hidden="true">·</span>
                        <time dateTime={item.created_at}>{fmtDate(item.created_at)}</time>
                      </div>
                      <div className="whitespace-pre-wrap leading-6 text-ink">{item.body}</div>
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={addNote} className="space-y-3 border-t border-line-soft pt-4">
                <label htmlFor="internal-note" className="label">Add a private note</label>
                <textarea
                  id="internal-note"
                  className="input min-h-[90px] resize-y"
                  placeholder="Share troubleshooting steps or useful context with your team…"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
                <div className="flex justify-end">
                  <Button variant="ghost" type="submit" loading={busy} disabled={!note.trim()}>Add note</Button>
                </div>
              </form>
            </SectionCard>
          </div>

          <aside className="order-1 space-y-4 lg:order-2">
            <SectionCard eyebrow="Ticket controls" title="Actions">
              <div className="space-y-4">
                <div className="rounded-control bg-muted px-4 py-3 text-sm">
                  <div className="text-xs text-ink-muted">Current assignee</div>
                  <div className="mt-1 font-semibold text-ink">{ticket.assigned_to_name || 'Not assigned'}</div>
                </div>

                {!isMine ? (
                  <Button className="w-full" loading={busy} onClick={assignSelf}>
                    {ticket.assigned_to ? 'Reassign to me' : 'Assign to me'}
                  </Button>
                ) : (
                  <Alert tone="success" message="This ticket is assigned to you." dismissible={false} />
                )}

                <Select
                  id="ticket-status"
                  label="Update status"
                  hint="Select any status to update this ticket."
                  value={ticket.status}
                  onChange={(event) => setStatus(event.target.value)}
                  disabled={busy}
                >
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>{STATUS_LABEL[status]}</option>
                  ))}
                </Select>

                {(ticket.first_response_at || ticket.sla_response_due_at || ticket.sla_resolve_due_at) && (
                  <div className="space-y-2 border-t border-line-soft pt-4 text-xs text-ink-muted">
                    {ticket.first_response_at && <p>First response: <strong className="text-ink-soft">{fmtDate(ticket.first_response_at)}</strong></p>}
                    {ticket.sla_response_due_at && <p>Response due: <strong className="text-ink-soft">{fmtDate(ticket.sla_response_due_at)}</strong></p>}
                    {ticket.sla_resolve_due_at && <p>Resolution due: <strong className="text-ink-soft">{fmtDate(ticket.sla_resolve_due_at)}</strong></p>}
                  </div>
                )}
              </div>
            </SectionCard>
          </aside>
        </div>

        <SectionCard eyebrow="Ticket history" title="Audit trail">
          {audit.length === 0 ? (
            <EmptyState compact title={loading ? 'Loading activity…' : 'No activity yet'} />
          ) : (
            <ul className="space-y-3">
              {audit.map((item) => {
                const from = formatValue(item.old_value);
                const to = formatValue(item.new_value);
                const hasChange = from !== '—' || to !== '—';
                return (
                  <li key={item.id} className="rounded-control border border-line p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-ink">
                        {AUDIT_ACTION_LABEL[item.action] || item.action}
                      </div>
                      <time dateTime={item.created_at} className="text-xs text-ink-muted">{fmtDate(item.created_at)}</time>
                    </div>
                    <div className="mt-1 text-xs text-ink-muted">{item.actor_name || 'System'}</div>
                    {hasChange && (
                      <div className="mt-2 text-xs leading-6 text-ink-soft">
                        {from !== '—' && <span>From <span className="font-semibold">{from}</span> </span>}
                        {to !== '—' && <span>to <span className="font-semibold">{to}</span></span>}
                      </div>
                    )}
                    <JsonDetails
                      label="Technical details"
                      className="mt-3"
                      value={hasChange ? { old_value: item.old_value ?? null, new_value: item.new_value ?? null } : null}
                    />
                  </li>
                );
              })}
            </ul>
          )}
          {loading && (
            <div className="mt-3 flex items-center gap-2 text-xs text-ink-muted">
              <Spinner className="h-4 w-4" /> Refreshing activity…
            </div>
          )}
        </SectionCard>
      </div>
    </Layout>
  );
}
