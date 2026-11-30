import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../common/Avatar';

const NAV_GROUPS = {
  customer: [
    {
      label: 'Workspace',
      links: [
        { to: '/customer', label: 'Overview', icon: 'grid', end: true },
        { to: '/customer/tickets', label: 'My tickets', icon: 'ticket', end: true },
        { to: '/settings', label: 'Settings', icon: 'settings' },
      ],
    },
    {
      label: 'Actions',
      links: [{ to: '/customer/tickets/new', label: 'New request', icon: 'plus', prominent: true }],
    },
  ],
  agent: [
    {
      label: 'Workspace',
      links: [
        { to: '/agent', label: 'Overview', icon: 'grid', end: true },
        { to: '/agent/queue', label: 'Ticket queue', icon: 'ticket' },
        { to: '/settings', label: 'Settings', icon: 'settings' },
      ],
    },
  ],
  admin: [
    {
      label: 'Workspace',
      links: [{ to: '/admin', label: 'Overview', icon: 'grid', end: true }],
    },
    {
      label: 'Team',
      links: [
        { to: '/admin/agents', label: 'Agents', icon: 'users' },
        { to: '/admin/agent-categories', label: 'Agent categories', icon: 'route' },
      ],
    },
    {
      label: 'Configuration',
      links: [
        { to: '/admin/categories', label: 'Categories', icon: 'folder' },
        { to: '/admin/slas', label: 'SLA rules', icon: 'clock' },
      ],
    },
    {
      label: 'Integrations & activity',
      links: [
        { to: '/admin/api-keys', label: 'API keys', icon: 'key' },
        { to: '/admin/webhooks', label: 'Webhook events', icon: 'bolt' },
        { to: '/admin/audit', label: 'Audit log', icon: 'list' },
      ],
    },
    {
      label: 'Account',
      links: [{ to: '/admin/settings', label: 'Settings', icon: 'settings' }],
    },
  ],
};

const ICON_PATHS = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  ticket: <><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v3a2.5 2.5 0 0 0 0 5v3a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5v-3a2.5 2.5 0 0 0 0-5z" /><path d="M9 8h6M9 12h6" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
  folder: <><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H10l2 2h7.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="m10.8 12.2 7.7-7.7 2 2-2 2 1.5 1.5-2 2-1.5-1.5-3 3" /></>,
  bolt: <path d="m13 2-3 8h7l-6 12 1-9H5z" />,
  route: <><circle cx="6" cy="19" r="3" /><circle cx="18" cy="5" r="3" /><path d="M9 19h5a4 4 0 0 0 0-8h-4a4 4 0 0 1 0-8h5" /></>,
  list: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.56V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.56V3a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.1A1.7 1.7 0 0 0 19.4 15Z" /></>,
};

function NavIcon({ name }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px] shrink-0">
      {ICON_PATHS[name]}
    </svg>
  );
}

export default function Sidebar({ open = false, onClose = () => {} }) {
  const { user } = useAuth();
  if (!user) return null;

  const groups = NAV_GROUPS[user.role] || NAV_GROUPS.customer;

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-ink/40 backdrop-blur-sm transition-opacity duration-200 md:hidden ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        id="app-sidebar"
        tabIndex={-1}
        className={`app-sidebar fixed inset-y-0 left-0 z-50 flex w-[18rem] max-w-[85vw] flex-col border-r shadow-lift outline-none transition-transform duration-200 ease-out md:sticky md:top-16 md:z-auto md:h-[calc(100vh-4rem)] md:w-64 md:max-w-none md:translate-x-0 md:shadow-none md:transition-none ${open ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Sidebar"
      >
        <div className="flex items-center justify-between border-b border-line-soft px-4 py-4 md:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar size="md" />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-ink">{user.full_name}</div>
              <div className="text-xs capitalize text-ink-muted">{user.role}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line text-ink-muted transition hover:bg-muted hover:text-ink"
            aria-label="Close navigation menu"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
              <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-6 overflow-y-auto px-3 py-5 md:px-4 md:py-6">
          {groups.map((group) => (
            <div key={group.label}>
              <div className="mb-2.5 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-muted">
                {group.label}
              </div>
              <div className="flex flex-col gap-1">
                {group.links.map((link) => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    end={link.end}
                    onClick={onClose}
                    className={({ isActive }) => `group relative flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-medium transition-all duration-150 ${link.prominent ? 'rounded-full' : ''} ${
                      isActive
                        ? 'bg-primary-soft text-primary shadow-sm shadow-primary/5'
                        : link.prominent
                          ? 'border border-primary/20 bg-primary-soft/70 text-primary hover:bg-primary-soft hover:text-primary-hover'
                          : 'text-ink-soft hover:bg-primary-soft/60 hover:text-ink'
                    }`}
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-primary" aria-hidden="true" />
                        )}
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${isActive ? 'bg-surface text-primary shadow-sm' : link.prominent ? 'bg-surface text-primary ring-1 ring-primary/20' : 'bg-muted/70 text-ink-muted group-hover:bg-surface group-hover:text-primary'}`}>
                          <NavIcon name={link.icon} />
                        </span>
                        <span className="truncate">{link.label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
