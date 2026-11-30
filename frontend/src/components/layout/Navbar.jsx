import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../common/Avatar';
import { settingsPath } from '../../utils/constants';

export default function Navbar({ onMenuClick }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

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
          <span className="flex min-w-0 items-center gap-2.5 truncate text-base font-bold tracking-tight text-ink sm:text-lg">
            <span className="truncate">
              HelpDesk<span className="text-primary"> Lite</span>
            </span>
            <span className="hidden text-lg font-light text-line lg:inline" aria-hidden="true">|</span>
            <span className="hidden truncate text-sm font-medium text-ink-muted lg:inline">
              Support workspace
            </span>
          </span>
        </Link>
      </div>

      {user && (
        <div className="flex shrink-0 items-center gap-3 sm:gap-4">
          <div className="hidden w-40 items-center gap-2 rounded-control border border-line bg-muted/70 px-3 py-2 transition-colors focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/10 lg:flex xl:w-52">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="m20 20-3.6-3.6" />
            </svg>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search"
              aria-label="Search"
              className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
            />
          </div>
          <Link
            to={settingsPath(user.role)}
            className="hidden items-center gap-3 rounded-full border border-line bg-muted/70 py-1.5 pl-1.5 pr-4 transition hover:border-ink-muted/30 hover:bg-muted sm:flex"
            aria-label="Account settings"
          >
            <Avatar size="sm" />
            <div className="leading-tight">
              <div className="max-w-36 truncate text-sm font-semibold text-ink-soft">{user.full_name}</div>
              <div className="text-[11px] font-medium capitalize tracking-wide text-ink-muted">{user.role}</div>
            </div>
          </Link>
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
