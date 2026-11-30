import { useEffect, useState } from 'react';
import Alert from './Alert';

const TRANSIENT_TONES = new Set(['success', 'info']);

export default function AutoDismissAlert({ message, children, className = '', tone = 'success', duration }) {
  const [visible, setVisible] = useState(true);
  const waitMs = duration ?? (TRANSIENT_TONES.has(tone) ? 3500 : 0);
  const contentKey = `${tone}|${message || ''}`;

  useEffect(() => {
    setVisible(true);
    if (!waitMs) return undefined;
    const timer = window.setTimeout(() => setVisible(false), waitMs);
    return () => window.clearTimeout(timer);
  }, [contentKey, waitMs]);

  if (!visible || (!message && !children)) return null;

  return (
    <Alert
      tone={tone}
      message={message}
      className={className}
      onClose={() => setVisible(false)}
    >
      {children}
    </Alert>
  );
}
