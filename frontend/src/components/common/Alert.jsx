import { useEffect, useState } from 'react';

const TONES = {
  error: 'alert-error',
  warning: 'alert-warning',
  success: 'alert-success',
  info: 'alert-info',
};

function AlertIcon({ tone }) {
  const common = {
    'aria-hidden': 'true',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.8',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className: 'alert-icon',
  };

  if (tone === 'success') {
    return <svg {...common}><path d="m5 13 4 4L19 7" /></svg>;
  }
  if (tone === 'warning') {
    return <svg {...common}><path d="M12 9v4m0 4h.01M10.3 3.8 2.5 17a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0Z" /></svg>;
  }
  if (tone === 'info') {
    return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" /></svg>;
  }
  return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 8v5m0 3h.01" /></svg>;
}

export default function Alert({
  tone = 'error',
  title,
  message,
  children,
  className = '',
  dismissible = true,
  onClose,
}) {
  const [visible, setVisible] = useState(true);
  const contentKey = `${tone}|${title || ''}|${message || ''}`;

  useEffect(() => {
    setVisible(true);
  }, [contentKey]);

  if (!visible || (!title && !message && !children)) return null;

  function dismiss() {
    setVisible(false);
    onClose?.();
  }

  return (
    <div
      role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'}
      className={`${TONES[tone] || TONES.error} ${className}`}
    >
      <AlertIcon tone={tone} />
      <div className="min-w-0 flex-1 leading-6">
        {title && <div className="font-semibold">{title}</div>}
        {message && <div>{message}</div>}
        {children}
      </div>
      {dismissible && (
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={dismiss}
          className="-mr-1 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md opacity-70 transition hover:opacity-100"
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
            <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </div>
  );
}
