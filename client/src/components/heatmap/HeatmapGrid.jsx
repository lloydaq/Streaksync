import { useEffect, useMemo, useRef } from 'react';
import { formatLong, weekday } from '@shared/dates.js';
import HeatmapTooltip from './HeatmapTooltip.jsx';

const CELL = 12;
const GAP = 3;
const STEP = CELL + GAP;
const LEFT = 30; // room for Mon / Wed / Fri
const TOP = 18; // room for month names
const SHADES = ['var(--color-heat-0)', 'var(--color-heat-1)', 'var(--color-heat-2)', 'var(--color-heat-3)', 'var(--color-heat-4)'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Public profiles only send each day's shade, so the text falls back to active or not.
function describe(day, isFuture, isFrozen) {
  if (isFuture) return `${formatLong(day.date)}: still to come`;
  if (isFrozen) return `${formatLong(day.date)}: missed, a streak freeze kept the streak going`;
  if (day.completed === undefined) return `${formatLong(day.date)}: ${day.level > 0 ? 'active' : 'no habits done'}`;
  const parts = [`${day.completed} of ${day.scheduled} habits done`];
  if (day.githubCount) parts.push(`${day.githubCount} GitHub contributions`);
  return `${formatLong(day.date)}: ${parts.join(', ')}`;
}

// The year heatmap as SVG. Module 1: ONE mouseover listener on the <svg> handles all 365
// cells (event delegation). It finds the cell with event.target.closest('[data-date]').
export default function HeatmapGrid({ heatmap, today }) {
  const svgRef = useRef(null);
  const tipRef = useRef(null);

  // Lay the days out in week columns, Sunday at the top, like GitHub.
  const frozen = useMemo(() => new Set(heatmap.frozenDays ?? []), [heatmap]);
  const { cells, monthLabels, width, byDate } = useMemo(() => {
    const first = heatmap.days[0]?.date ?? `${heatmap.year}-01-01`;
    const offset = weekday(first); // empty slots before 1 January
    const cells = heatmap.days.map((day, i) => {
      const slot = i + offset;
      return { day, x: LEFT + Math.floor(slot / 7) * STEP, y: TOP + (slot % 7) * STEP, future: day.date > today };
    });
    const monthLabels = [];
    cells.forEach((c) => {
      if (c.day.date.endsWith('-01')) monthLabels.push({ x: c.x, label: MONTHS[Number(c.day.date.slice(5, 7)) - 1] });
    });
    const weeks = Math.ceil((heatmap.days.length + offset) / 7);
    return { cells, monthLabels, width: LEFT + weeks * STEP, byDate: new Map(cells.map((c) => [c.day.date, c])) };
  }, [heatmap, today]);

  // Plain DOM events on purpose, so the delegation is easy to see and explain.
  useEffect(() => {
    const svg = svgRef.current;
    const tip = tipRef.current;
    if (!svg || !tip) return;

    function handleOver(event) {
      const cell = event.target.closest('[data-date]');
      if (!cell) {
        tip.classList.add('hidden');
        return;
      }
      const c = byDate.get(cell.dataset.date);
      tip.textContent = describe(c.day, c.future, frozen.has(c.day.date)); // textContent, never innerHTML
      const box = cell.getBoundingClientRect();
      tip.style.transform = `translate(${Math.round(box.left + box.width / 2)}px, ${Math.round(box.top - 30)}px) translateX(-50%)`;
      tip.classList.remove('hidden');
    }
    const hide = () => tip.classList.add('hidden');

    svg.addEventListener('mouseover', handleOver);
    svg.addEventListener('mouseleave', hide);
    window.addEventListener('scroll', hide, { passive: true });
    return () => {
      svg.removeEventListener('mouseover', handleOver);
      svg.removeEventListener('mouseleave', hide);
      window.removeEventListener('scroll', hide);
    };
  }, [byDate, frozen]);

  // Keep the newest weeks in view on a narrow screen, where the grid scrolls sideways.
  const scrollRef = useRef(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [heatmap]);

  const height = TOP + 7 * STEP;
  return (
    <div ref={scrollRef} className="-mx-1 overflow-x-auto px-1 pb-1">
      {/* The viewBox scales the grid to the panel's width; below 580px it scrolls instead of shrinking. */}
      <svg
        ref={svgRef} viewBox={`0 0 ${width} ${height}`} width="100%" className="block min-w-[580px]"
        role="img" aria-label={`Habit heatmap for ${heatmap.year}: active on ${heatmap.activeDays} of ${heatmap.daysSoFar} days`}
      >
        {monthLabels.map((m) => (
          <text key={m.label} x={m.x} y={11} fontSize="9" fill="var(--color-faint)">{m.label}</text>
        ))}
        {[['Mon', 1], ['Wed', 3], ['Fri', 5]].map(([label, row]) => (
          <text key={label} x={0} y={TOP + row * STEP + CELL - 3} fontSize="9" fill="var(--color-faint)">{label}</text>
        ))}
        {cells.map(({ day, x, y, future }) => (
          <rect
            key={day.date}
            data-date={day.date}
            x={x} y={y} width={CELL} height={CELL} rx="2.5"
            fill={SHADES[day.level]}
            stroke={day.date === today ? 'var(--color-fg)' : 'none'}
            strokeWidth={day.date === today ? 1.5 : 0}
            opacity={future ? 0.4 : 1}
            aria-label={describe(day, future, frozen.has(day.date))}
          />
        ))}
        {/* A day a streak freeze covered: a small light square inside the empty cell. */}
        {cells.filter((c) => frozen.has(c.day.date)).map(({ day, x, y }) => (
          <rect key={`f-${day.date}`} x={x + 4} y={y + 4} width={CELL - 8} height={CELL - 8} rx="1" fill="var(--color-muted)" pointerEvents="none" />
        ))}
      </svg>
      <HeatmapTooltip ref={tipRef} />
    </div>
  );
}


// The heatmap while it loads: the same 53 x 7 grid at the same size, empty squares with a soft
// wave of light passing across the weeks.
export function HeatmapSkeleton() {
  const weeks = 53;
  const width = LEFT + weeks * STEP;
  const height = TOP + 7 * STEP;
  return (
    <div className="-mx-1 overflow-x-hidden px-1 pb-1" role="status" aria-label="Loading the heatmap" aria-busy="true">
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" className="heatmap-skeleton block min-w-[580px]" aria-hidden>
        {Array.from({ length: weeks }, (_, w) =>
          Array.from({ length: 7 }, (_, d) => (
            <rect
              key={`${w}-${d}`} x={LEFT + w * STEP} y={TOP + d * STEP} width={CELL} height={CELL} rx="2.5"
              style={{ animationDelay: `${(w + d) * 28}ms` }}
            />
          ))
        )}
      </svg>
    </div>
  );
}
