import { useState } from 'react';
import { fmtDate } from '../../utils/format';
import EmptyState from '../common/EmptyState';
import Alert from '../common/Alert';
import Button from '../common/Button';

export default function TicketThread({
  messages = [],
  onSend,
  disabled = false,
  placeholder = 'Write a reply…',
  replyHint = 'Your reply will be visible to the support team.',
}) {
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (!reply.trim() || !onSend) return;
    setError('');
    setBusy(true);
    try {
      await onSend(reply);
      setReply('');
    } catch (sendError) {
      setError(sendError?.response?.data?.error || 'Your reply could not be sent. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {messages.length === 0 ? (
        <EmptyState compact title="No messages yet" message="Start the conversation." />
      ) : (
        <ul className="space-y-3">
          {messages.map((message) => {
            const isCustomer = message.sender_role === 'customer';
            return (
              <li
                key={message.id}
                className={`rounded-card border p-4 text-sm ${isCustomer ? 'border-line bg-surface' : 'border-primary/20 bg-primary-soft/60'}`}
              >
                <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                  <span className="font-semibold text-ink-soft">{message.sender_name}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium capitalize">{message.sender_role}</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={message.created_at}>{fmtDate(message.created_at)}</time>
                </div>
                <div className="whitespace-pre-wrap leading-7 text-ink">{message.body}</div>
              </li>
            );
          })}
        </ul>
      )}

      {!disabled ? (
        <form onSubmit={submit} className="space-y-3 border-t border-line-soft pt-4">
          {error && <Alert message={error} />}
          <label htmlFor="ticket-reply" className="sr-only">Write a reply</label>
          <textarea
            id="ticket-reply"
            className="input min-h-[96px] resize-y"
            placeholder={placeholder}
            value={reply}
            onChange={(event) => setReply(event.target.value)}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-ink-muted">{replyHint}</span>
            <Button type="submit" loading={busy} disabled={!reply.trim()}>Send reply</Button>
          </div>
        </form>
      ) : (
        <Alert tone="info" message="This ticket is closed. Replies are disabled." />
      )}
    </div>
  );
}
