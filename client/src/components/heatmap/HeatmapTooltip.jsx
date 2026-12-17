import { forwardRef } from 'react';

// The tooltip is moved and filled straight from the DOM event handler (textContent and
// style.transform), so hovering over 365 cells never re-renders React.
const HeatmapTooltip = forwardRef(function HeatmapTooltip(_props, ref) {
  return (
    <div
      ref={ref}
      role="tooltip"
      className="pointer-events-none fixed left-0 top-0 z-30 hidden whitespace-nowrap rounded-md border border-line bg-surface-2 px-2 py-1 text-xs shadow-lg"
    />
  );
});
export default HeatmapTooltip;
