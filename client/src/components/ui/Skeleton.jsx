// Loading placeholders at the size of what will load, so nothing jumps when data arrives.
// Flat grey with a soft sheen passing over it (.skeleton in index.css).
export function Skeleton({ className = '' }) {
  const corner = /(^|\s)rounded-/.test(className) ? '' : 'rounded-lg';
  return <span className={`skeleton block ${corner} ${className}`} aria-hidden />;
}

export function PanelSkeleton({ rows = 3, label = 'Loading' }) {
  return (
    <div className="panel" role="status" aria-label={label}>
      <Skeleton className="mb-5 h-5 w-40" />
      <div className="space-y-3">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-6 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
            <Skeleton className="h-4 w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}
