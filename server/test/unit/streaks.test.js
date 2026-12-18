// The streak rules from section 12 of the build plan. Run: npm test
import { describe, it, expect } from 'vitest';
import { currentStreak, longestStreak, overallStreaks, heatLevel, isScheduled, streakStats, isDue, doneInWeek, badgeList } from '../../src/services/streaks.js';
import { addDays, todayIn, daysBetween, isLocalDate, weekday } from '../../../shared/dates.js';

const daily = (startDate = '2026-11-01', archivedOn = null) => ({ startDate, archivedOn, schedule: { kind: 'daily', days: [] } });
const monToFri = { startDate: '2026-11-01', archivedOn: null, schedule: { kind: 'weekdays', days: [1, 2, 3, 4, 5] } };
const set = (...days) => new Set(days);

describe('currentStreak', () => {
  it('today not done yet: counts from yesterday', () => {
    expect(currentStreak(daily(), set('2026-12-14', '2026-12-15'), '2026-12-16')).toBe(2);
  });
  it('today done: includes today', () => {
    expect(currentStreak(daily(), set('2026-12-14', '2026-12-15', '2026-12-16'), '2026-12-16')).toBe(3);
  });
  it('missed yesterday: streak is 0', () => {
    expect(currentStreak(daily(), set('2026-12-14'), '2026-12-16')).toBe(0);
  });
  it('weekend skipped for a Mon-Fri habit', () => {
    expect(currentStreak(monToFri, set('2026-12-11', '2026-12-14'), '2026-12-14')).toBe(2);
  });
  it('today not scheduled (Sunday)', () => {
    expect(currentStreak(monToFri, set('2026-12-11'), '2026-12-13')).toBe(1);
  });
  it('archived habit: days after archiving do not break it', () => {
    const done = new Set();
    for (let d = '2026-12-01'; d <= '2026-12-09'; d = addDays(d, 1)) done.add(d);
    expect(currentStreak(daily('2026-12-01', '2026-12-10'), done, '2026-12-16')).toBe(9);
  });
  it('nothing done ever', () => {
    expect(currentStreak(daily(), set(), '2026-12-16')).toBe(0);
  });
});

describe('longestStreak', () => {
  it('finds the longest run', () => {
    expect(longestStreak(daily('2026-12-01'), set('2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-06'), '2026-12-16')).toBe(3);
  });
  it('an open today does not reset the run', () => {
    expect(longestStreak(daily('2026-12-14'), set('2026-12-14', '2026-12-15'), '2026-12-16')).toBe(2);
  });
});

describe('overallStreaks', () => {
  it('counts active days in a row', () => {
    expect(overallStreaks(set('2026-12-10', '2026-12-14', '2026-12-15', '2026-12-16'), '2026-12-16')).toMatchObject({ current: 3, longest: 3, freezes: 0 });
  });
  it('no activity', () => {
    expect(overallStreaks(set(), '2026-12-16')).toEqual({ current: 0, longest: 0, freezes: 0, frozen: [] });
  });
});

describe('dates', () => {
  it('year rollover', () => expect(addDays('2026-12-31', 1)).toBe('2027-01-01'));
  it('leap day', () => expect(addDays('2028-02-28', 1)).toBe('2028-02-29'));
  it('India after 6:30 pm UTC is already tomorrow', () => {
    expect(todayIn('Asia/Kolkata', new Date('2026-12-16T19:00:00Z'))).toBe('2026-12-17');
  });
  it('New York before 5 am UTC is still yesterday', () => {
    expect(todayIn('America/New_York', new Date('2026-12-16T03:00:00Z'))).toBe('2026-12-15');
  });
  it('daysBetween and weekday', () => {
    expect(daysBetween('2026-01-01', '2026-12-31')).toBe(364);
    expect(weekday('2026-12-17')).toBe(4); // Thursday
  });
  it('isLocalDate rejects impossible dates', () => {
    expect(isLocalDate('2026-12-17')).toBe(true);
    expect(isLocalDate('2026-13-01')).toBe(false);
    expect(isLocalDate('2026-02-30')).toBe(false);
    expect(isLocalDate('tomorrow')).toBe(false);
  });
});

describe('isScheduled and heatLevel', () => {
  it('not scheduled before the start date', () => expect(isScheduled(daily('2026-12-10'), '2026-12-09')).toBe(false));
  it('levels 0 to 4', () => {
    expect(heatLevel(0, 4)).toBe(0);
    expect(heatLevel(1, 4)).toBe(1);
    expect(heatLevel(2, 4)).toBe(2);
    expect(heatLevel(3, 4)).toBe(3);
    expect(heatLevel(4, 4)).toBe(4);
    expect(heatLevel(1, 0)).toBe(1); // bonus tick on a day with nothing scheduled
  });
});

// Every day from `from` to `to`, inclusive, except the ones listed in `skip`.
function run(from, to, skip = []) {
  const done = new Set();
  for (let d = from; d <= to; d = addDays(d, 1)) if (!skip.includes(d)) done.add(d);
  return done;
}

describe('streak freezes', () => {
  it('7 days in a row earn a freeze that covers the next miss', () => {
    const done = run('2026-12-01', '2026-12-10', ['2026-12-08']); // 7 done, miss the 8th, then 9-10
    const s = streakStats(daily('2026-12-01'), done, '2026-12-10');
    expect(s.current).toBe(9); // the frozen day does not count
    expect(s.frozen).toEqual(['2026-12-08']);
    expect(s.freezes).toBe(0);
  });
  it('a miss before 7 days still breaks the streak', () => {
    const done = run('2026-12-01', '2026-12-10', ['2026-12-05']);
    expect(currentStreak(daily('2026-12-01'), done, '2026-12-10')).toBe(5);
  });
  it('two misses in a row with one freeze break the streak', () => {
    const done = run('2026-12-01', '2026-12-12', ['2026-12-08', '2026-12-09']);
    expect(currentStreak(daily('2026-12-01'), done, '2026-12-12')).toBe(3);
  });
  it('banks at most two freezes', () => {
    const done = run('2026-11-01', '2026-11-28'); // 28 days earn 4, capped at 2
    expect(streakStats(daily('2026-11-01'), done, '2026-11-28').freezes).toBe(2);
  });
  it('the overall streak uses freezes too', () => {
    const active = run('2026-12-01', '2026-12-10', ['2026-12-08']);
    expect(overallStreaks(active, '2026-12-10')).toMatchObject({ current: 9, frozen: ['2026-12-08'] });
  });
});

describe('weekly goals', () => {
  // 3 times a week, started on Sunday 29 November 2026. Weeks start on Sunday.
  const weekly = { startDate: '2026-11-29', archivedOn: null, schedule: { kind: 'weekly', days: [], timesPerWeek: 3 } };

  it('every day is open for a weekly goal', () => {
    expect(isScheduled(weekly, '2026-12-02')).toBe(true);
  });
  it('counts the ticks in the current week', () => {
    expect(doneInWeek(set('2026-12-06', '2026-12-08', '2026-12-05'), '2026-12-09')).toBe(2); // the 5th is last week
  });
  it('is due until the target is met, and on a day it was ticked', () => {
    const done = set('2026-12-06', '2026-12-07', '2026-12-08');
    expect(isDue(weekly, done, '2026-12-09')).toBe(false);
    expect(isDue(weekly, done, '2026-12-08')).toBe(true);
    expect(isDue(weekly, set('2026-12-06'), '2026-12-09')).toBe(true);
  });
  it('counts weeks in a row that met the target, and the open week does not break it', () => {
    const done = set('2026-11-29', '2026-11-30', '2026-12-01', '2026-12-06', '2026-12-08', '2026-12-10', '2026-12-14');
    const s = streakStats(weekly, done, '2026-12-15');
    expect(s).toMatchObject({ current: 2, longest: 2, unit: 'week' });
  });
  it('a whole week under target breaks it', () => {
    const done = set('2026-11-29', '2026-11-30', '2026-12-01', '2026-12-06');
    expect(currentStreak(weekly, done, '2026-12-15')).toBe(0);
  });
});

describe('badges', () => {
  it('earned from the longest streak and finished challenges', () => {
    const b = badgeList(31, 0);
    expect(b.filter((x) => x.earned).map((x) => x.id)).toEqual(['streak-7', 'streak-30']);
    expect(b.find((x) => x.id === 'streak-100').progress).toBe(31);
    expect(badgeList(0, 2).find((x) => x.id === 'challenge-finisher').earned).toBe(true);
  });
});
