export default function SectionCard({
  eyebrow,
  title,
  description,
  actions,
  children,
  className = '',
  bodyClassName = 'p-5 sm:p-6',
  headerClassName = 'px-5 py-4 sm:px-6',
}) {
  const actionItems = Array.isArray(actions) ? actions.filter(Boolean) : actions ? [actions] : [];
  const hasHeader = Boolean(eyebrow || title || description || actionItems.length);

  return (
    <section className={`card overflow-hidden ${className}`}>
      {hasHeader && (
        <div className={`flex flex-col gap-3 border-b border-line-soft sm:flex-row sm:items-center sm:justify-between ${headerClassName}`}>
          <div className="min-w-0">
            {eyebrow && <div className="section-eyebrow">{eyebrow}</div>}
            {title && <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">{title}</h2>}
            {description && <p className="mt-1 text-sm leading-6 text-ink-soft">{description}</p>}
          </div>
          {actionItems.length > 0 && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">{actionItems}</div>
          )}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
