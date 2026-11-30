/** Admin has a settings page under its own section; other roles use the shared one. */
export function settingsPath(role) {
  return role === 'admin' ? '/admin/settings' : '/settings';
}

export const STATUSES = ['open', 'in_progress', 'waiting_on_customer', 'resolved', 'closed'];
export const STATUS_TRANSITIONS = {
  open: ['in_progress'],
  in_progress: ['waiting_on_customer', 'resolved'],
  waiting_on_customer: ['in_progress', 'resolved'],
  resolved: ['closed', 'in_progress'],
  closed: [],
};
export const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

export const STATUS_LABEL = {
  open: 'Open',
  in_progress: 'In Progress',
  waiting_on_customer: 'Waiting on Customer',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const PRIORITY_LABEL = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

export const STATUS_COLOR = {
  open: 'bg-primary-soft text-primary ring-primary/20',
  in_progress: 'bg-warning-soft text-warning ring-warning/20',
  waiting_on_customer: 'bg-info-soft text-info ring-info/20',
  resolved: 'bg-success-soft text-success ring-success/20',
  closed: 'bg-muted text-ink-soft ring-line',
};

export const PRIORITY_COLOR = {
  low: 'bg-muted text-ink-soft ring-line',
  medium: 'bg-info-soft text-info ring-info/20',
  high: 'bg-warning-soft text-warning ring-warning/20',
  urgent: 'bg-danger-soft text-danger ring-danger/20',
};

export const AUDIT_ACTION_LABEL = {
  ticket_created: 'Ticket created',
  status_changed: 'Status changed',
  assigned: 'Ticket assigned',
  message_added: 'Reply added',
  note_added: 'Internal note added',
  sla_breached: 'SLA breached',
  survey_submitted: 'Survey submitted',
  auto_closed: 'Automatically closed',
  'profile.updated': 'Profile updated',
  'profile.password_changed': 'Password changed',
  'profile.photo_updated': 'Profile photo changed',
  'profile.photo_removed': 'Profile photo removed',
  'profile.preferences_updated': 'Preferences updated',
  'profile.sessions_revoked': 'Other sessions signed out',
};

export const WEBHOOK_STATUS_LABEL = {
  pending: 'Pending',
  delivered: 'Delivered',
  failed: 'Failed',
};

export const AUDIT_ACTIONS = [
  'ticket_created',
  'status_changed',
  'assigned',
  'message_added',
  'note_added',
  'sla_breached',
  'survey_submitted',
  'auto_closed',
  'profile.updated',
  'profile.password_changed',
  'profile.photo_updated',
  'profile.photo_removed',
  'profile.preferences_updated',
  'profile.sessions_revoked',
];

export const WEBHOOK_EVENT_TYPES = [
  'ticket.created',
  'ticket.status_changed',
  'ticket.resolved',
  'ticket.sla_breach',
];