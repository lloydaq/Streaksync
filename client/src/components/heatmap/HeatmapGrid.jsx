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

function describe(day, isFuture) {
  if (isFuture) return `${formatLong(day.date)}: still to come`;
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
      tip.textContent = describe(c.day, c.future); // textContent, never innerHTML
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
  }, [byDate]);

  const height = TOP + 7 * STEP;
  return (
    <div className="overflow-x-auto pb-2">
      <svg ref={svgRef} width={width} height={height} role="img" aria-label={`Habit heatmap for ${heatmap.year}`}>
        {monthLabels.map((m) => (
          <text key={m.label} x={m.x} y={11} fontSize="10" fill="var(--color-muted)">{m.label}</text>
        ))}
        {[['Mon', 1], ['Wed', 3], ['Fri', 5]].map(([label, row]) => (
          <text key={label} x={0} y={TOP + row * STEP + CELL - 2} fontSize="10" fill="var(--color-muted)">{label}</text>
        ))}
        {cells.map(({ day, x, y, future }) => (
          <rect
            key={day.date}
            data-date={day.date}
            x={x} y={y} width={CELL} height={CELL} rx="2"
            fill={SHADES[day.level]}
            stroke={day.date === today ? 'var(--color-fg)' : 'var(--color-line)'}
            strokeWidth={day.date === today ? 1.5 : 0.5}
            opacity={future ? 0.35 : 1}
            aria-label={describe(day, future)}
          />
        ))}
      </svg>
      <HeatmapTooltip ref={tipRef} />
    </div>
  );
}

