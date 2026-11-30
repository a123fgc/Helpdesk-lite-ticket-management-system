export default function EmptyState({ title = 'Nothing here', message, subtitle, action, compact = false }) {
  const detail = message ?? subtitle;

  return (
    <div className={`flex flex-col items-center justify-center text-center ${compact ? 'px-4 py-8' : 'px-6 py-12'}`}>
      <div className={`mb-4 flex shrink-0 items-center justify-center rounded-card bg-muted text-ink-muted ring-1 ring-inset ring-line ${compact ? 'h-11 w-11' : 'h-14 w-14'}`}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={compact ? 'h-5 w-5' : 'h-7 w-7'}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M20 13V7a2 2 0 0 0-2-2h-3.2a1 1 0 0 1-.7-.29l-1.42-1.42A1 1 0 0 0 11.98 3H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 13h4m-2 5 4-4m0 0 4 4m-4-4v8" />
        </svg>
      </div>
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {detail && <p className="mt-1.5 max-w-sm text-sm leading-6 text-ink-soft">{detail}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
