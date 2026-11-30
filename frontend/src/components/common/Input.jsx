import { useId } from 'react';

function useFieldIds(id, name, hint, error) {
  const generatedId = useId();
  const inputId = id || name || generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;

  return {
    inputId,
    hintId,
    errorId,
    describedBy: [hintId, errorId].filter(Boolean).join(' ') || undefined,
  };
}

function FieldMessage({ hintId, errorId, hint, error }) {
  return (
    <>
      {hint && <p id={hintId} className="field-hint">{hint}</p>}
      {error && (
        <p id={errorId} className="field-error" role="alert">
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="mt-0.5 h-3.5 w-3.5 shrink-0">
            <circle cx="10" cy="10" r="8" /><path strokeLinecap="round" d="M10 6v4m0 3h.01" />
          </svg>
          <span>{error}</span>
        </p>
      )}
    </>
  );
}

export default function Input({ label, error, hint, trailing, className = '', id, ...rest }) {
  const { inputId, hintId, errorId, describedBy } = useFieldIds(id, rest.name, hint, error);
  const existingDescribedBy = rest['aria-describedby'];
  const finalDescribedBy = [existingDescribedBy, describedBy].filter(Boolean).join(' ') || undefined;

  return (
    <div className={className}>
      {label && <label htmlFor={inputId} className="label">{label}</label>}
      <div className="relative">
        <input
          {...rest}
          id={inputId}
          aria-invalid={error ? true : rest['aria-invalid']}
          aria-describedby={finalDescribedBy}
          className={`input ${trailing ? 'pr-11' : ''} ${error ? 'input-error' : ''}`}
        />
        {trailing && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-2">{trailing}</div>
        )}
      </div>
      <FieldMessage hintId={hintId} errorId={errorId} hint={hint} error={error} />
    </div>
  );
}

export function Textarea({ label, error, hint, className = '', rows = 4, id, ...rest }) {
  const { inputId, hintId, errorId, describedBy } = useFieldIds(id, rest.name, hint, error);
  const existingDescribedBy = rest['aria-describedby'];
  const finalDescribedBy = [existingDescribedBy, describedBy].filter(Boolean).join(' ') || undefined;

  return (
    <div className={className}>
      {label && <label htmlFor={inputId} className="label">{label}</label>}
      <textarea
        {...rest}
        id={inputId}
        rows={rows}
        aria-invalid={error ? true : rest['aria-invalid']}
        aria-describedby={finalDescribedBy}
        className={`input resize-y ${error ? 'input-error' : ''}`}
      />
      <FieldMessage hintId={hintId} errorId={errorId} hint={hint} error={error} />
    </div>
  );
}

export function Select({ label, error, hint, children, className = '', id, ...rest }) {
  const { inputId, hintId, errorId, describedBy } = useFieldIds(id, rest.name, hint, error);
  const existingDescribedBy = rest['aria-describedby'];
  const finalDescribedBy = [existingDescribedBy, describedBy].filter(Boolean).join(' ') || undefined;

  return (
    <div className={className}>
      {label && <label htmlFor={inputId} className="label">{label}</label>}
      <select
        {...rest}
        id={inputId}
        aria-invalid={error ? true : rest['aria-invalid']}
        aria-describedby={finalDescribedBy}
        className={`input ${error ? 'input-error' : ''}`}
      >
        {children}
      </select>
      <FieldMessage hintId={hintId} errorId={errorId} hint={hint} error={error} />
    </div>
  );
}
