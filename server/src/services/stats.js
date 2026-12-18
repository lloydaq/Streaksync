// Everything the dashboard shows, worked out from check-ins.
// The two MongoDB aggregation pipelines (Module 5: Aggregate) live here: heatmap and leaderboard.
import { getDb } from '../db.js';
import { addDays, daysBetween, daysInYear, todayIn, weekday } from '../../../shared/dates.js';
import { streakStats, overallStreaks, isScheduled, isDue, doneInWeek, weekStart, heatLevel, badgeList } from './streaks.js';
import * as habitsRepo from '../repos/habits.js';
import * as checkinsRepo from '../repos/checkins.js';
import * as githubDaysRepo from '../repos/githubDays.js';
import * as challengesRepo from '../repos/challenges.js';

// Group a user's check-ins by habit: Map(habitId string -> Set of dates), plus the set of active days.
export async function loadDoneSets(userId) {
  const rows = await checkinsRepo.datesForUser(userId);
  const byHabit = new Map();
  const activeDays = new Set();
  for (const { habitId, date } of rows) {
    const key = String(habitId);
    if (!byHabit.has(key)) byHabit.set(key, new Set());
    byHabit.get(key).add(date);
    activeDays.add(date);
  }
  return { byHabit, activeDays };
}

// One habit with today's state and its streak numbers.
function withStreaks(h, done, today) {
  const s = streakStats(h, done, today);
  return {
    ...h,
    scheduledToday: isDue(h, done, today),
    doneToday: done.has(today),
    currentStreak: s.current,
    longestStreak: s.longest,
    streakUnit: s.unit,
    freezes: s.freezes,
    ...(h.schedule.kind === 'weekly' && { doneThisWeek: doneInWeek(done, today) }),
  };
}

// GET /api/habits: the active habits with today's state and their streaks.
export async function habitsWithStreaks(user) {
  const today = todayIn(user.timezone);
  const [habits, { byHabit }] = await Promise.all([habitsRepo.listActive(user._id), loadDoneSets(user._id)]);
  return habits.map((h) => withStreaks(h, byHabit.get(String(h._id)) ?? new Set(), today));
}

// GET /api/habits/:id: one habit with its streaks, completion rate and weekday pattern.
export async function habitDetail(user, habit) {
  const today = todayIn(user.timezone);
  const { byHabit } = await loadDoneSets(user._id);
  const done = byHabit.get(String(habit._id)) ?? new Set();
  const last = habit.archivedOn && habit.archivedOn <= today ? addDays(habit.archivedOn, -1) : today;

  // Per weekday (0 = Sunday): how often it was expected, and how often it was done.
  const weekdays = Array.from({ length: 7 }, (_, day) => ({ day, scheduled: 0, done: 0 }));
  let scheduled = 0;
  let doneScheduled = 0;
  for (let d = habit.startDate; d <= last; d = addDays(d, 1)) {
    if (!isScheduled(habit, d)) continue;
    const w = weekdays[weekday(d)];
    w.scheduled++;
    scheduled++;
    if (done.has(d)) {
      w.done++;
      doneScheduled++;
    }
  }

  // A day habit's rate is days done of days due. A weekly goal's is whole weeks that met
  // the target (the current week is still open, so it is left out).
  let completionRate = scheduled ? doneScheduled / scheduled : null;
  if (habit.schedule.kind === 'weekly') {
    let weeks = 0;
    let met = 0;
    for (let w = weekStart(habit.startDate); addDays(w, 6) <= last && w < weekStart(today); w = addDays(w, 7)) {
      weeks++;
      if (doneInWeek(done, w) >= habit.schedule.timesPerWeek) met++;
    }
    completionRate = weeks ? met / weeks : null;
  }
  return { ...withStreaks(habit, done, today), totalDone: done.size, completionRate, weekdays };
}

// GraphQL dashboard: today's numbers and the overall streak.
export async function dashboard(user) {
  const today = todayIn(user.timezone);
  const [habits, { byHabit, activeDays }] = await Promise.all([habitsRepo.listActive(user._id), loadDoneSets(user._id)]);
  const due = habits.filter((h) => isDue(h, byHabit.get(String(h._id)) ?? new Set(), today));
  const doneToday = due.filter((h) => byHabit.get(String(h._id))?.has(today)).length;
  const { current, longest, freezes } = overallStreaks(activeDays, today);
  return { today, doneToday, scheduledToday: due.length, currentStreak: current, longestStreak: longest, freezes };
}

// Badges: streak milestones from the longest overall streak, and challenges finished
// (every day of a challenge that has ended).
export async function badges(user) {
  const today = todayIn(user.timezone);
  const [{ activeDays }, challenges] = await Promise.all([loadDoneSets(user._id), challengesRepo.listForUser(user._id)]);
  const { longest } = overallStreaks(activeDays, today);
  const ended = challenges.filter((c) => c.endDate < today);
  const counts = await Promise.all(
    ended.map((c) => {
      const p = c.participants.find((x) => String(x.userId) === String(user._id));
      return p ? checkinsRepo.countForHabitBetween(p.habitId, c.startDate, c.endDate) : 0;
    }),
  );
  const finished = ended.filter((c, i) => counts[i] >= c.durationDays).length;
  return badgeList(longest, finished);
}

// The public profile: streaks, the year's shades (never habit names) and badges.
export async function profile(user, year) {
  const today = todayIn(user.timezone);
  const [hm, { activeDays }, earned] = await Promise.all([heatmap(user, year), loadDoneSets(user._id), badges(user)]);
  const { current, longest } = overallStreaks(activeDays, today);
  return {
    login: user.login,
    name: user.name ?? null,
    avatarUrl: user.avatarUrl ?? null,
    memberSince: user.createdAt,
    today,
    publicProfile: Boolean(user.publicProfile),
    currentStreak: current,
    longestStreak: longest,
    year: hm.year,
    activeDays: hm.activeDays,
    daysSoFar: hm.daysSoFar,
    days: hm.days.map(({ date, level }) => ({ date, level })),
    badges: earned,
  };
}

// Streak numbers for any user (used for challenge participants).
export async function userStreaks(user) {
  const today = todayIn(user.timezone);
  const { activeDays } = await loadDoneSets(user._id);
  const { current, longest } = overallStreaks(activeDays, today);
  return { currentStreak: current, longestStreak: longest, doneToday: activeDays.has(today) };
}

// ---------- Heatmap ----------
// Pipeline 1: how many check-ins on each day of the year. One round trip, grouped by date.
export function heatmapPipeline(userId, year, habitId) {
  const match = { userId, date: { $gte: `${year}-01-01`, $lte: `${year}-12-31` } };
  if (habitId) match.habitId = habitId;
  return [
    { $match: match },
    { $group: { _id: '$date', completed: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ];
}

export async function heatmap(user, year, habitId = null) {
  const db = getDb();
  const today = todayIn(user.timezone);
  const [grouped, allHabits, ghDays, { byHabit, activeDays: everActive }] = await Promise.all([
    db.collection('checkins').aggregate(heatmapPipeline(user._id, year, habitId)).toArray(),
    habitsRepo.listAll(user._id),
    githubDaysRepo.forYear(user._id, year),
    loadDoneSets(user._id),
  ]);
  const habits = habitId ? allHabits.filter((h) => String(h._id) === String(habitId)) : allHabits;
  const doneFor = (h) => byHabit.get(String(h._id)) ?? new Set();
  // A weekly goal can be done on any day, so it only counts as expected on the days it was done:
  // it raises a day's shade and never lowers one.
  const expectedOn = (h, d) => (h.schedule.kind === 'weekly' ? isScheduled(h, d) && doneFor(h).has(d) : isScheduled(h, d));

  // Days a streak freeze covered: the habit's own when one habit is shown, otherwise the overall streak's.
  const frozenAll = habitId
    ? (habits[0] ? streakStats(habits[0], doneFor(habits[0]), today).frozen : [])
    : overallStreaks(everActive, today).frozen;
  const frozenDays = frozenAll.filter((d) => d.startsWith(`${year}-`));
  const completedOn = new Map(grouped.map((g) => [g._id, g.completed]));
  const githubOn = new Map(ghDays.map((g) => [g.date, g.count]));

  // "scheduled" is easier and clearer in JavaScript than in the pipeline: at most 366 days x a few habits.
  const days = [];
  let activeDays = 0;
  const total = daysInYear(year);
  for (let i = 0, d = `${year}-01-01`; i < total; i++, d = addDays(d, 1)) {
    const future = d > today;
    const scheduled = future ? 0 : habits.filter((h) => expectedOn(h, d)).length;
    const completed = completedOn.get(d) ?? 0;
    const level = heatLevel(completed, scheduled);
    if (level > 0) activeDays++;
    days.push({ date: d, completed, scheduled, level, githubCount: githubOn.get(d) ?? 0 });
  }
  const thisYear = Number(today.slice(0, 4));
  const daysSoFar = year < thisYear ? total : year > thisYear ? 0 : daysBetween(`${year}-01-01`, today) + 1;
  return { year, activeDays, daysSoFar, days, frozenDays };
}

// ---------- Challenge leaderboard ----------
// Pipeline 2: every participant with how many days they did inside the challenge window, best first.
export function leaderboardPipeline(challengeId) {
  return [
    { $match: { _id: challengeId } },
    { $unwind: '$participants' },
    {
      $lookup: {
        from: 'checkins',
        let: { hid: '$participants.habitId', s: '$startDate', e: '$endDate' },
        pipeline: [
          { $match: { $expr: { $and: [
            { $eq: ['$habitId', '$$hid'] },
            { $gte: ['$date', '$$s'] },
            { $lte: ['$date', '$$e'] },
          ] } } },
          { $count: 'n' },
        ],
        as: 'progress',
      },
    },
    {
      $lookup: {
        from: 'users', localField: 'participants.userId', foreignField: '_id', as: 'user',
        pipeline: [{ $project: { login: 1, name: 1, avatarUrl: 1, timezone: 1 } }],
      },
    },
    {
      $project: {
        _id: 0,
        user: { $first: '$user' },
        habitId: '$participants.habitId',
        progressDays: { $ifNull: [{ $first: '$progress.n' }, 0] },
      },
    },
    { $sort: { progressDays: -1, 'user.login': 1 } },
  ];
}

export const leaderboard = (challengeId) => getDb().collection('challenges').aggregate(leaderboardPipeline(challengeId)).toArray();
