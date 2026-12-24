import { forwardRef } from 'react';

// The tooltip is moved and filled straight from the DOM event handler (textContent and
// style.transform), so hovering over 365 cells never re-renders React.
const HeatmapTooltip = forwardRef(function HeatmapTooltip(_props, ref) {
  return (
    <div
      ref={ref}
      role="tooltip"
      className="num pointer-events-none fixed left-0 top-0 z-30 hidden whitespace-nowrap rounded-lg bg-raised px-2.5 py-1.5 text-xs shadow-[0_8px_24px_var(--color-pop-shadow)]"
    />
  );
});
export default HeatmapTooltip;
