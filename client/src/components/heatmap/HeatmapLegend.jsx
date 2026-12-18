const SHADES = ['var(--color-heat-0)', 'var(--color-heat-1)', 'var(--color-heat-2)', 'var(--color-heat-3)', 'var(--color-heat-4)'];

// Each swatch is the cell itself, scaled down. The freeze swatch shows only when one was used.
export default function HeatmapLegend({ showFreeze = false }) {
  return (
    <div className="flex items-center gap-1.5 text-xs text-faint" aria-hidden>
      {showFreeze && (
        <span className="mr-3 flex items-center gap-1.5">
          <span className="grid size-3 place-items-center rounded-[3px] bg-heat-0"><span className="size-1 rounded-[1px] bg-muted" /></span>
          Freeze
        </span>
      )}
      Less
      {SHADES.map((c) => (
        <span key={c} className="size-3 rounded-[3px]" style={{ background: c }} />
      ))}
      More
    </div>
  );
}
