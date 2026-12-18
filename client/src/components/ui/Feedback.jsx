// The three states every block handles the same way: loading, error and empty.
// They render inside the block that owns them, so the rest of the screen keeps working.
import { LoaderCircle, CircleAlert } from 'lucide-react';

export function Spinner({ label = 'Loading' }) {
  return (
    <div className="flex items-center gap-2 py-6 text-sm text-faint" role="status">
      <LoaderCircle className="animate-spin" size={16} aria-hidden /> {label}...
    </div>
  );
}

export function ErrorMessage({ error, onRetry }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-surface-2 p-4 text-sm" role="alert">
      <CircleAlert className="mt-0.5 shrink-0 text-danger" size={16} aria-hidden />
      <div className="min-w-0 flex-1">
        <p>{error?.message ?? 'Something went wrong.'}</p>
        {onRetry && (
          <button className="link mt-2 text-sm" onClick={() => onRetry()}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ title, children }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-5 py-6 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function FieldError({ message, id }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-xs text-danger">
      {message}
    </p>
  );
}
