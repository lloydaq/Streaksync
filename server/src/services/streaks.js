// Pure streak maths (Module 1: variables, loops, functions, objects, arrays).
// No database here, so every rule is unit tested with plain arrays (test/unit/streaks.test.js).
import { addDays, weekday } from '../../../shared/dates.js';

// Is the habit expected on day d? After its start date, before it was archived,
// and on one of its weekdays (or every day for a daily habit).
export function isScheduled(habit, d) {
  if (d < habit.startDate) return false;
  if (habit.archivedOn && d >= habit.archivedOn) return false;
  return habit.schedule.kind === 'daily' || habit.schedule.days.includes(weekday(d));
}

// done: a Set of 'YYYY-MM-DD' strings on which this habit was ticked.
// Walk back from today counting scheduled days that are done. Unscheduled days are skipped.
// Today does not break the streak until it is over.
export function currentStreak(habit, done, today) {
  let d = today;
  let n = 0;
  if (isScheduled(habit, d) && !done.has(d)) d = addDays(d, -1); // today is still open
  while (d >= habit.startDate) {
    if (isScheduled(habit, d)) {
      if (!done.has(d)) break;
      n++;
    }
    d = addDays(d, -1);
  }
  return n;
}

// Longest run ever, found by walking forward once.
export function longestStreak(habit, done, today) {
  let best = 0;
  let run = 0;
  for (let d = habit.startDate; d <= today; d = addDays(d, 1)) {
    if (!isScheduled(habit, d)) continue;
    if (done.has(d)) best = Math.max(best, ++run);
    else if (d !== today) run = 0;
  }
  return best;
}

// Overall streak: a day is "active" if at least one habit was done that day.
// Same two functions, with a stand-in daily habit that starts on the first active day.
export function overallStreaks(activeDays, today) {
  if (activeDays.size === 0) return { current: 0, longest: 0 };
  const first = [...activeDays].sort()[0];
  const standIn = { startDate: first, archivedOn: null, schedule: { kind: 'daily', days: [] } };
  return { current: currentStreak(standIn, activeDays, today), longest: longestStreak(standIn, activeDays, today) };
}

// Heatmap shade 0-4 from how many habits were done vs scheduled that day.
export function heatLevel(completed, scheduled) {
  if (completed <= 0) return 0;
  if (scheduled <= 0) return 1; // a bonus tick on a day with nothing scheduled
  const share = Math.min(completed, scheduled) / scheduled;
  if (share >= 1) return 4;
  if (share >= 0.7) return 3;
  if (share >= 0.4) return 2;
  return 1;
}
