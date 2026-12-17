// The three states every page handles the same way: loading, error and empty.
import { LoaderCircle, CircleAlert } from 'lucide-react';

export function Spinner({ label = 'Loading' }) {
  return (
    <div className="flex items-center gap-2 p-6 text-sm text-muted" role="status">
      <LoaderCircle className="animate-spin" size={18} aria-hidden /> {label}...
    </div>
  );
}

export function ErrorMessage({ error, onRetry }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm" role="alert">
      <CircleAlert className="mt-0.5 shrink-0 text-danger" size={18} aria-hidden />
      <div className="flex-1">
        <p>{error?.message ?? 'Something went wrong'}</p>
        {onRetry && (
          <button className="mt-2 text-link underline" onClick={() => onRetry()}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ title, children }) {
  return (
    <div className="rounded-lg border border-dashed border-line p-6 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function FieldError({ message, id }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-xs text-danger">
      {message}
    </p>
  );
}
