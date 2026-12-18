// One cell of the figure strip at the top of the dashboard. Data comes in as props.
// A label above the value, the unit as a smaller grey suffix, a plain caption under it.
export default function StatCard({ label, value, unit, hint }) {
  return (
    <div className="min-w-0 px-4 py-4 sm:px-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="num mt-1 text-2xl leading-8">
        {value}
        {unit && <span className="ml-1 text-sm text-faint">{unit}</span>}
      </p>
      {hint && <p className="num mt-0.5 text-xs text-faint">{hint}</p>}
    </div>
  );
}

// Groups the cells into one panel split by 1px dividers: 4 across on desktop, 2 x 2 on a phone.
export function StatStrip({ children }) {
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-[20px] bg-surface lg:grid-cols-4 [&>*]:border-line max-lg:[&>*:nth-child(odd)]:border-r max-lg:[&>*:nth-child(-n+2)]:border-b lg:[&>*:not(:last-child)]:border-r">
      {children}
    </div>
  );
}
