import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Layout from '../../components/layout/Layout';
import SectionCard from '../../components/common/SectionCard';
import Alert from '../../components/common/Alert';
import Spinner from '../../components/common/Spinner';
import EmptyState from '../../components/common/EmptyState';
import { DetailSkeleton } from '../../components/common/Skeleton';
import TicketStatusBadge from '../../components/tickets/TicketStatusBadge';
import TicketThread from '../../components/tickets/TicketThread';
import { ticketsApi, messagesApi } from '../../api/endpoints';
import { fmtDate, fmtRequestSubject } from '../../utils/format';
import { downloadAttachment } from '../../utils/downloadAttachment';

export default function TicketDetail() {
  const { id } = useParams();
  const requestVersion = useRef(0);
  const [ticket, setTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [messagesError, setMessagesError] = useState('');
  const [attachmentError, setAttachmentError] = useState('');

  const load = useCallback(async ({ reset = false, silent = false } = {}) => {
    const request = ++requestVersion.current;
    if (!silent) setLoading(true);
    setError('');
    setMessagesError('');
    if (reset) {
      setTicket(null);
      setMessages([]);
    }

    const [ticketResult, messagesResult] = await Promise.allSettled([
      ticketsApi.get(id),
      messagesApi.list(id),
    ]);
    if (request !== requestVersion.current) return;

    if (ticketResult.status === 'fulfilled') {
      setTicket(ticketResult.value.data);
    } else {
      setError(ticketResult.reason?.response?.data?.error || 'Could not load this ticket');
    }
    if (messagesResult.status === 'fulfilled') {
      setMessages(messagesResult.value.data);
    } else {
      setMessagesError('Conversation could not be loaded. Refresh the page to try again.');
    }
    if (!silent) setLoading(false);
  }, [id]);

  useEffect(() => {
    load({ reset: true });
    return () => { requestVersion.current += 1; };
  }, [load]);

  async function sendReply(body) {
    await messagesApi.create(id, body);
    await load({ silent: true });
  }

  async function downloadFile(attachment) {
    setAttachmentError('');
    try {
      await downloadAttachment(id, attachment);
    } catch {
      setAttachmentError('Could not download attachment');
    }
  }

  if (loading && !ticket) {
    return <Layout><DetailSkeleton /></Layout>;
  }
  if (error && !ticket) {
    return (
      <Layout>
        <Alert message={error}>
          <button type="button" className="btn-ghost mt-2" onClick={() => load({ reset: true })}>Try again</button>
        </Alert>
      </Layout>
    );
  }
  if (!ticket) return null;

  return (
    <Layout>
      <div className="mx-auto max-w-4xl space-y-5">
        <Link to="/customer/tickets" className="inline-flex items-center gap-2 text-sm font-semibold text-ink-muted transition hover:text-primary">
          <span aria-hidden="true">←</span> My tickets
        </Link>

        <SectionCard bodyClassName="space-y-5 p-5 sm:p-7">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Request #{ticket.ticket_number} <span className="mx-1">·</span> {ticket.category_name}
              </div>
              <h1 className="mt-2 break-words text-2xl font-semibold tracking-tight text-ink">{fmtRequestSubject(ticket.subject, ticket.ticket_number)}</h1>
            </div>
            <TicketStatusBadge status={ticket.status} priority={ticket.priority} />
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2 border-y border-line-soft py-3 text-xs text-ink-muted">
            <span>Created {fmtDate(ticket.created_at)}</span>
            <span>{ticket.assigned_to_name ? `Assigned to ${ticket.assigned_to_name}` : 'Waiting for an agent'}</span>
          </div>

          <div>
            <div className="section-eyebrow">Request details</div>
            <div className="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink-soft">{ticket.description}</div>
          </div>

          {ticket.attachments?.length > 0 && (
            <div className="border-t border-line-soft pt-4">
              <div className="section-eyebrow">Attachments</div>
              {attachmentError && <Alert message={attachmentError} className="mt-2" />}
              <ul className="mt-2 flex flex-wrap gap-2">
                {ticket.attachments.map((attachment) => (
                  <li key={attachment.id}>
                    <button
                      type="button"
                      onClick={() => downloadFile(attachment)}
                      className="inline-flex min-h-9 items-center gap-2 rounded-control border border-line bg-muted px-3 py-1.5 text-xs font-semibold text-primary transition hover:border-primary/30 hover:bg-primary-soft"
                    >
                      <span aria-hidden="true">↓</span>
                      {attachment.original_name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </SectionCard>

        <SectionCard
          eyebrow="Support conversation"
          title="Messages"
          description="Replies and updates about your request appear here."
        >
          {messagesError && <Alert tone="warning" message={messagesError} className="mb-4" />}
          <TicketThread
            messages={messages}
            onSend={sendReply}
            disabled={ticket.status === 'closed'}
          />
          {loading && (
            <div className="mt-4 flex items-center gap-2 text-xs text-ink-muted">
              <Spinner className="h-4 w-4" /> Refreshing conversation…
            </div>
          )}
          {!loading && messages.length === 0 && !ticket.description && (
            <EmptyState compact title="No conversation yet" />
          )}
        </SectionCard>
      </div>
    </Layout>
  );
}
