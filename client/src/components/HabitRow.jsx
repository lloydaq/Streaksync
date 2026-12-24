import { Link } from 'react-router';
import { Check, Archive, Lock, ChevronUp, ChevronDown } from 'lucide-react';
import { iconFor } from '../lib/icons.js';
import { scheduleText, streakText, streakUnit } from '../lib/habits.js';

// One habit in today's list. A real <input type="checkbox">, drawn as a round tick, so it
// works with the keyboard and screen readers. The title opens the habit's own page.
// The GitHub habit is locked: it ticks itself. In reorder mode the row shows move buttons.
export default function HabitRow({ habit, pending, onToggle, onArchive, reordering, isFirst, isLast, onMove }) {
  const Icon = iconFor(habit.icon);
  const isGithub = habit.type === 'github';
  const isWeekly = habit.schedule.kind === 'weekly';
  const due = habit.scheduledToday;
  let sub = isGithub ? scheduleText(habit) : [habit.description, scheduleText(habit)].filter(Boolean).join(' · ');
  if (isWeekly) sub = `${habit.doneThisWeek} of ${habit.schedule.timesPerWeek} this week${habit.description ? ` · ${habit.description}` : ''}`;
  else if (!due) sub = `Not due today · ${sub}`;

  return (
    <li data-habit={habit.id} className={`group flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2 transition-colors hover:bg-surface-2 ${due || reordering ? '' : 'opacity-60'}`}>
      {reordering ? (
        <span className="flex shrink-0 flex-col">
          <button onClick={() => onMove(-1)} disabled={isFirst} className="grid h-5 w-7 place-items-center rounded text-faint hover:text-fg disabled:opacity-25" aria-label={`Move ${habit.title} up`}>
            <ChevronUp size={16} />
          </button>
          <button onClick={() => onMove(1)} disabled={isLast} className="grid h-5 w-7 place-items-center rounded text-faint hover:text-fg disabled:opacity-25" aria-label={`Move ${habit.title} down`}>
            <ChevronDown size={16} />
          </button>
        </span>
      ) : (
        <span className="relative grid size-6 shrink-0 place-items-center">
          <input
            type="checkbox"
            aria-label={`Done today: ${habit.title}`}
            className="peer size-6 cursor-pointer appearance-none rounded-full border-[1.5px] border-control transition-colors checked:border-accent checked:bg-accent hover:border-fg disabled:cursor-not-allowed disabled:hover:border-control checked:disabled:hover:border-accent"
            checked={habit.doneToday}
            disabled={isGithub || pending}
            onChange={(e) => onToggle(habit, e.currentTarget)}
          />
          <Check size={14} strokeWidth={3} className="pop pointer-events-none absolute hidden text-on-accent peer-checked:block" aria-hidden />
        </span>
      )}
      <Icon size={16} className="hidden shrink-0 text-faint sm:block" aria-hidden />
      <div className="min-w-0 flex-1">
        <Link to={`/habits/${habit.id}`} className={`block truncate text-sm font-medium hover:underline hover:decoration-control hover:underline-offset-4 ${habit.doneToday ? 'text-muted line-through decoration-faint' : ''}`}>
          {habit.title}
        </Link>
        <span className="block truncate text-xs text-faint">{sub}</span>
      </div>
      {isGithub && (
        <span className="pill pill-quiet hidden sm:inline-flex">
          <Lock size={11} aria-hidden /> Auto
        </span>
      )}
      <span className="num shrink-0 text-right text-sm sm:w-20" title={`Longest: ${streakText(habit.longestStreak, habit.streakUnit)}`}>
        {habit.currentStreak > 0 ? (
          <>{habit.currentStreak}<span className="ml-1 text-xs text-faint">{streakUnit(habit.currentStreak, habit.streakUnit)}</span></>
        ) : (
          <span className="text-faint" aria-label="No streak">–</span>
        )}
      </span>
      {isGithub || reordering ? (
        <span className="hidden w-9 shrink-0 sm:block" aria-hidden />
      ) : (
        <button
          onClick={() => onArchive(habit)}
          className="btn btn-icon shrink-0 opacity-100 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
          aria-label={`Archive ${habit.title}`} title="Archive"
        >
          <Archive size={16} />
        </button>
      )}
    </li>
  );
}
