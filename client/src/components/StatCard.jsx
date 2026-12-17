// One of the four cards at the top of the dashboard. Data comes in as props.
export default function StatCard({ label, value, hint, icon: Icon, children }) {
  return (
    <div className="flex items-center gap-4 rounded-xl border border-line bg-surface p-4">
      {children ?? (Icon && (
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-heat-1 text-heat-4">
          <Icon size={22} aria-hidden />
        </span>
      ))}
      <div className="min-w-0">
        <p className="text-sm text-muted">{label}</p>
        <p className="text-2xl font-semibold">{value}</p>
        {hint && <p className="truncate text-xs text-muted">{hint}</p>}
      </div>
    </div>
  );
}
