import Card from './ui/Card.jsx';
import { addDays, weekday } from '@shared/dates.js';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// The last seven days as columns: the green fill is the share of that day's habits done,
// the figure under it is the count. Read from the same heatmap data as the year grid.
export default function WeekCard({ days, today }) {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((date) => ({ date, day: byDate.get(date) }));
  const shown = week.filter((w) => w.day);
  const done = shown.reduce((n, w) => n + w.day.completed, 0);
  const scheduled = shown.reduce((n, w) => n + w.day.scheduled, 0);

  return (
    <Card title="Last 7 days" meta={scheduled ? `${done} of ${scheduled} done` : null} >
      <ol className="grid grid-cols-7 gap-2" aria-label="Habits done on each of the last seven days">
        {week.map(({ date, day }) => {
          const share = day && day.scheduled ? Math.min(day.completed / day.scheduled, 1) : day?.completed ? 1 : 0;
          const label = date === today ? 'Today' : DAY[weekday(date)];
          return (
            <li key={date} className="flex flex-col items-center gap-2" aria-label={day ? `${label}: ${day.completed} of ${day.scheduled} done` : `${label}: no data`}>
              <div className="relative h-20 w-full max-w-12 overflow-hidden rounded-lg bg-raised" aria-hidden>
                <span className="absolute inset-x-0 bottom-0 rounded-lg bg-accent transition-[height] duration-500" style={{ height: `${share * 100}%` }} />
              </div>
              <span className={`num text-xs ${date === today ? 'text-fg' : 'text-faint'}`} aria-hidden>{label}</span>
              <span className="num -mt-1.5 text-xs text-faint" aria-hidden>{day ? `${day.completed}/${day.scheduled}` : '–'}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
