export default function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  meta,
  breadcrumbs,
  children,
  className = '',
}) {
  const actionItems = Array.isArray(actions) ? actions.filter(Boolean) : actions ? [actions] : [];

  return (
    <div className={`page-header ${className}`}>
      <div className="min-w-0">
        {breadcrumbs && <div className="mb-3 text-sm text-ink-muted">{breadcrumbs}</div>}
        {eyebrow && <div className="page-eyebrow">{eyebrow}</div>}
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-subtitle">{description}</p>}
        {meta && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-muted">{meta}</div>}
        {children}
      </div>
      {actionItems.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actionItems}</div>
      )}
    </div>
  );
}
