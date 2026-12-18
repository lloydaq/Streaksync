// Words for a habit's schedule and streak, shared by the list and the habit page.
export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_NAMES_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function scheduleText(habit) {
  if (habit.type === 'github') return 'Ticks itself when you push to GitHub';
  const s = habit.schedule;
  if (s.kind === 'daily') return 'Every day';
  if (s.kind === 'weekly') return `${s.timesPerWeek} ${s.timesPerWeek === 1 ? 'time' : 'times'} a week`;
  return s.days.map((d) => DAY_NAMES[d]).join(', ');
}

// "days" or "weeks", singular for 1. unit comes from the server: 'day' or 'week'.
export const streakUnit = (n, unit = 'day') => `${unit === 'week' ? 'week' : 'day'}${n === 1 ? '' : 's'}`;
export const streakText = (n, unit) => `${n} ${streakUnit(n, unit)}`;
