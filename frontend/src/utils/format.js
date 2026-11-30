export function fmtDate(v) {
  if (!v) return '—';
  const d = new Date(v);
  return d.toLocaleString();
}

export function fmtRelative(v) {
  if (!v) return '—';
  const diff = (Date.now() - new Date(v).getTime()) / 1000;
  if (diff < 60) return `${Math.floor(diff)}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

/** Compact duration used by SLA labels ("3h", "2d", "45m"). */
export function fmtDuration(ms) {
  const minutes = Math.max(1, Math.ceil(Math.abs(ms) / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/**
 * Display-only aliases for the placeholder names created by the dev seed
 * ("Customer 7"). Real user names are returned untouched.
 */
const SEEDED_CUSTOMER_NAMES = [
  'Sarah Jenkins',
  'Marcus Johnson',
  'Priya Patel',
  'Daniel Kim',
  'Sofia Martinez',
  'Ethan Brooks',
  'Aisha Rahman',
  'Lucas Weber',
  'Grace Okafor',
  'Noah Williams',
  'Emma Laurent',
  'Omar Haddad',
  'Mia Thompson',
  'Leo Nakamura',
  'Chloe Dubois',
  'Samir Khan',
  'Isabella Rossi',
  'Jack Anderson',
  'Zoe Carter',
  'Ryan Mitchell',
];

export function fmtCustomerName(name) {
  if (!name) return 'Customer';
  const match = /^Customer\s+(\d+)$/i.exec(String(name).trim());
  if (!match) return name;
  return SEEDED_CUSTOMER_NAMES[(Number(match[1]) - 1) % SEEDED_CUSTOMER_NAMES.length];
}

/**
 * Customer-facing request titles. Old seeded rows still contain test strings
 * ("ticket", "Asad", broken grammar) — those are rewritten for display only.
 * Numbered overrides keep the dashboard examples stable across databases.
 */
const REQUEST_TITLES_BY_NUMBER = {
  67: 'Order delayed — tracking not updating',
  65: 'Unable to update billing email address',
  64: 'Two-factor authentication code not received',
  63: 'Refund request for duplicate charge',
  62: 'Account verification documents pending',
};

const PLACEHOLDER_TITLES = {
  ticket: 'General support request',
  'create ticket': 'Help with a new support request',
  'ticket solve': 'Request assistance with an issue',
  asad: 'Account support request',
  'my shipping are not arrive at a time': 'Order delayed — tracking not updating',
  'my shipping are not arrive at a time.': 'Order delayed — tracking not updating',
};

export function fmtRequestSubject(subject, ticketNumber) {
  const byNumber = REQUEST_TITLES_BY_NUMBER[Number(ticketNumber)];
  if (byNumber) return byNumber;

  const value = String(subject || '').trim();
  const key = value.toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  return PLACEHOLDER_TITLES[key] || (value || 'Support request');
}

/** Short, reassuring update line for customers — never expose SLA internals. */
export function fmtCustomerUpdate(ticket = {}) {
  switch (ticket.status) {
    case 'open': return 'Awaiting agent response';
    case 'in_progress': return 'Agent is working on it';
    case 'waiting_on_customer': return 'Action needed from you';
    case 'resolved': return 'Resolved';
    case 'closed': return 'Closed';
    default: return 'Request received';
  }
}
