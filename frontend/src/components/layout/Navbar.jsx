import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

function initials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'U';
}

export default function Navbar({ onMenuClick }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <header className="app-topbar">
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        {user && (
          <button
            type="button"
            onClick={onMenuClick}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-line bg-surface text-ink-soft transition hover:bg-muted hover:text-ink md:hidden"
            aria-label="Open navigation menu"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
              <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        )}
        <Link to="/" className="flex min-w-0 items-center gap-3" aria-label="HelpDesk Lite home">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary text-sm font-bold text-white shadow-sm shadow-primary/20">
            H
          </span>
          <span className="truncate text-base font-bold tracking-tight text-ink sm:text-lg">
            HelpDesk<span className="text-primary"> Lite</span>
          </span>
        </Link>
        {user && (
          <span className="hidden border-l border-line pl-5 text-sm font-medium text-ink-muted lg:block">
            Support workspace
          </span>
        )}
      </div>

      {user && (
        <div className="flex shrink-0 items-center gap-4 sm:gap-5">
          <div className="hidden items-center gap-3 rounded-full border border-line bg-muted/70 py-1.5 pl-1.5 pr-4 sm:flex">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">
              {initials(user.full_name)}
            </span>
            <div className="leading-tight">
              <div className="max-w-36 truncate text-sm font-semibold text-ink-soft">{user.full_name}</div>
              <div className="text-[11px] font-medium capitalize tracking-wide text-ink-muted">{user.role}</div>
            </div>
          </div>
          <span className="hidden h-8 w-px bg-line sm:block" aria-hidden="true" />
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            className="btn-ghost min-h-9 px-3 py-1.5 text-xs sm:text-sm"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
            </svg>
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      )}
    </header>
  );
}
