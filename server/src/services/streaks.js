// Pure streak maths (Module 1: variables, loops, functions, objects, arrays).
// No database here, so every rule is unit tested with plain arrays (test/unit/streaks.test.js).
import { addDays, weekday } from '../../../shared/dates.js';

// Streak freezes: every 7 scheduled days done in a row earn one freeze (at most 2 banked).
// A missed day is then covered by a freeze automatically: the streak survives, but the
// frozen day does not add to it. Two misses with one freeze still break the streak.
export const FREEZE_EVERY = 7;
export const MAX_FREEZES = 2;

// Weeks start on Sunday, like the heatmap's columns.
export const weekStart = (d) => addDays(d, -weekday(d));

// Is the habit expected on day d? After its start date, before it was archived,
// and on one of its weekdays (or every day for a daily habit). A weekly goal
// ("3 times a week") can be done on any day, so every day is open for it.
export function isScheduled(habit, d) {
  if (d < habit.startDate) return false;
  if (habit.archivedOn && d >= habit.archivedOn) return false;
  const { kind, days } = habit.schedule;
  return kind === 'daily' || kind === 'weekly' || days.includes(weekday(d));
}

// How many times a weekly habit was done in the week that contains d.
export function doneInWeek(done, d) {
  const start = weekStart(d);
  let n = 0;
  for (let i = 0; i < 7; i++) if (done.has(addDays(start, i))) n++;
  return n;
}

// Does the habit still need doing on day d? A weekly goal is due until the week's target is
// met (and stays listed on a day it was ticked, so it can be unticked).
export function isDue(habit, done, d) {
  if (!isScheduled(habit, d)) return false;
  if (habit.schedule.kind !== 'weekly') return true;
  return done.has(d) || doneInWeek(done, d) < habit.schedule.timesPerWeek;
}

// One walk forward from the start date gives the current streak, the longest one,
// the freezes still banked and the days a freeze covered.
// done: a Set of 'YYYY-MM-DD' strings on which this habit was ticked.
// Today does not break the streak until it is over.
export function streakStats(habit, done, today) {
  if (habit.schedule.kind === 'weekly') return weeklyStats(habit, done, today);
  let run = 0;
  let best = 0;
  let freezes = 0;
  const frozen = [];
  for (let d = habit.startDate; d <= today; d = addDays(d, 1)) {
    if (!isScheduled(habit, d)) continue;
    if (done.has(d)) {
      run++;
      best = Math.max(best, run);
      if (run % FREEZE_EVERY === 0 && freezes < MAX_FREEZES) freezes++;
    } else if (d === today) {
      continue; // today is still open
    } else if (run > 0 && freezes > 0) {
      freezes--;
      frozen.push(d);
    } else {
      run = 0;
      freezes = 0;
    }
  }
  return { current: run, longest: best, freezes, frozen, unit: 'day' };
}

// A weekly goal counts weeks in a row that met the target. The current week (or the last,
// cut short by archiving) stays open, so an unfinished week does not break the streak.
function weeklyStats(habit, done, today) {
  const target = habit.schedule.timesPerWeek;
  const end = habit.archivedOn && habit.archivedOn <= today ? addDays(habit.archivedOn, -1) : today;
  let run = 0;
  let best = 0;
  for (let w = weekStart(habit.startDate); w <= end; w = addDays(w, 7)) {
    const met = doneInWeek(done, w) >= target;
    if (met) {
      run++;
      best = Math.max(best, run);
    } else if (addDays(w, 6) <= end) {
      run = 0; // only a whole week that missed its target breaks the streak
    }
  }
  return { current: run, longest: best, freezes: 0, frozen: [], unit: 'week' };
}

export const currentStreak = (habit, done, today) => streakStats(habit, done, today).current;
export const longestStreak = (habit, done, today) => streakStats(habit, done, today).longest;

// Overall streak: a day is "active" if at least one habit was done that day.
// The same walk, with a stand-in daily habit that starts on the first active day.
export function overallStreaks(activeDays, today) {
  if (activeDays.size === 0) return { current: 0, longest: 0, freezes: 0, frozen: [] };
  const first = [...activeDays].sort()[0];
  const standIn = { startDate: first, archivedOn: null, schedule: { kind: 'daily', days: [] } };
  const { current, longest, freezes, frozen } = streakStats(standIn, activeDays, today);
  return { current, longest, freezes, frozen };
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

// Badges from the longest overall streak and finished challenges.
export const STREAK_BADGES = [7, 30, 100];
export function badgeList(longest, challengesFinished) {
  return [
    ...STREAK_BADGES.map((n) => ({
      id: `streak-${n}`,
      title: `${n}-day streak`,
      description: `Tick at least one habit ${n} days in a row.`,
      earned: longest >= n,
      progress: Math.min(longest, n),
      goal: n,
    })),
    {
      id: 'challenge-finisher',
      title: 'Challenge finisher',
      description: 'Do every day of a challenge until it ends.',
      earned: challengesFinished > 0,
      progress: Math.min(challengesFinished, 1),
      goal: 1,
    },
  ];
}
