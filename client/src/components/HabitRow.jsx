import { Flame, Archive, Lock } from 'lucide-react';
import { iconFor } from '../lib/icons.js';

// One habit in today's list. A real <input type="checkbox"> with a <label>, so it works
// with the keyboard and screen readers. The GitHub habit is locked: it ticks itself.
export default function HabitRow({ habit, pending, onToggle, onArchive }) {
  const Icon = iconFor(habit.icon);
  const isGithub = habit.type === 'github';
  const id = `habit-${habit.id}`;
  return (
    <li className={`flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-2 ${habit.scheduledToday ? '' : 'opacity-60'}`}>
      <input
        id={id}
        type="checkbox"
        className="size-5 shrink-0 accent-accent disabled:cursor-not-allowed"
        checked={habit.doneToday}
        disabled={isGithub || pending}
        onChange={() => onToggle(habit)}
      />
      <span className="grid size-8 shrink-0 place-items-center rounded-md" style={{ background: `${habit.color}22`, color: habit.color }}>
        <Icon size={16} aria-hidden />
      </span>
      <label htmlFor={id} className={`min-w-0 flex-1 cursor-pointer ${habit.doneToday ? 'text-muted line-through' : ''}`}>
        <span className="block truncate text-sm font-medium">{habit.title}</span>
        <span className="block text-xs text-muted">
          {isGithub ? 'Ticks itself when you push to GitHub' : habit.scheduledToday ? 'Due today' : 'Not due today'}
        </span>
      </label>
      {isGithub && (
        <span className="flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-xs text-muted">
          <Lock size={12} aria-hidden /> auto
        </span>
      )}
      <span className="flex items-center gap-1 text-xs text-warn" title={`Longest: ${habit.longestStreak} days`}>
        <Flame size={14} aria-hidden /> {habit.currentStreak}
      </span>
      {!isGithub && (
        <button onClick={() => onArchive(habit)} className="rounded p-1 text-muted hover:text-danger" aria-label={`Archive ${habit.title}`} title="Archive">
          <Archive size={16} />
        </button>
      )}
    </li>
  );
}
