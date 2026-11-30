import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';

const SIZES = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl sm:h-28 sm:w-28',
};

function initials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'U';
}

/** The signed-in user's photo, with an initials fallback everywhere. */
export default function Avatar({ size = 'md', name, className = '' }) {
  const { user, avatarUrl } = useAuth();
  const [imageFailed, setImageFailed] = useState(false);
  const displayName = name || user?.full_name || 'User';

  useEffect(() => setImageFailed(false), [avatarUrl]);

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft font-bold text-primary ${SIZES[size] || SIZES.md} ${className}`}
      aria-hidden="true"
    >
      {avatarUrl && !imageFailed ? (
        <img
          src={avatarUrl}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setImageFailed(true)}
        />
      ) : (
        initials(displayName)
      )}
    </span>
  );
}
