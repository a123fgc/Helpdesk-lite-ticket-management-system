export default function JsonDetails({ label = 'Technical details', value, className = '' }) {
  if (value === undefined || value === null || value === '') return null;

  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);

  return (
    <details className={`group rounded-control border border-line bg-muted/60 ${className}`}>
      <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-xs font-semibold text-ink-soft transition hover:text-ink">
        <span>{label}</span>
        <span className="text-ink-muted group-open:hidden">Show</span>
        <span className="hidden text-ink-muted group-open:inline">Hide</span>
      </summary>
      <pre className="max-h-72 overflow-auto border-t border-line-soft bg-surface px-4 py-3 text-xs leading-6 text-ink-soft">
        {text}
      </pre>
    </details>
  );
}
