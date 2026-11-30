export default function FilterBar({ title = 'Filters', activeCount = 0, onClear, children, className = '' }) {
  return (
    <div className={`card p-4 sm:p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 text-ink-muted">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M7 12h10m-7 6h4" />
          </svg>
          {title}
          {activeCount > 0 && (
            <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">
              {activeCount} active
            </span>
          )}
        </div>
        {onClear && activeCount > 0 && (
          <button type="button" onClick={onClear} className="text-xs font-semibold text-primary transition hover:text-primary-hover">
            Clear filters
          </button>
        )}
      </div>
      {children}
    </div>
  );
}
