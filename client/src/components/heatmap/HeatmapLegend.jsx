const SHADES = ['var(--color-heat-0)', 'var(--color-heat-1)', 'var(--color-heat-2)', 'var(--color-heat-3)', 'var(--color-heat-4)'];

export default function HeatmapLegend() {
  return (
    <div className="flex items-center gap-1 text-xs text-muted" aria-hidden>
      Less
      {SHADES.map((c) => (
        <span key={c} className="size-3 rounded-sm border border-line" style={{ background: c }} />
      ))}
      More
    </div>
  );
}
