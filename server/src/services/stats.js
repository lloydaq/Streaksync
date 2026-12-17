// Everything the dashboard shows, worked out from check-ins.
// The two MongoDB aggregation pipelines (Module 5: Aggregate) live here: heatmap and leaderboard.
import { getDb } from '../db.js';
import { addDays, daysBetween, daysInYear, todayIn } from '../../../shared/dates.js';
import { currentStreak, longestStreak, overallStreaks, isScheduled, heatLevel } from './streaks.js';
import * as habitsRepo from '../repos/habits.js';
import * as checkinsRepo from '../repos/checkins.js';
import * as githubDaysRepo from '../repos/githubDays.js';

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

// GET /api/habits: the active habits with today's state and their streaks.
export async function habitsWithStreaks(user) {
  const today = todayIn(user.timezone);
  const [habits, { byHabit }] = await Promise.all([habitsRepo.listActive(user._id), loadDoneSets(user._id)]);
  return habits.map((h) => {
    const done = byHabit.get(String(h._id)) ?? new Set();
    return {
      ...h,
      scheduledToday: isScheduled(h, today),
      doneToday: done.has(today),
      currentStreak: currentStreak(h, done, today),
      longestStreak: longestStreak(h, done, today),
    };
  });
}

// GraphQL dashboard: today's numbers and the overall streak.
export async function dashboard(user) {
  const today = todayIn(user.timezone);
  const [habits, { byHabit, activeDays }] = await Promise.all([habitsRepo.listActive(user._id), loadDoneSets(user._id)]);
  const due = habits.filter((h) => isScheduled(h, today));
  const doneToday = due.filter((h) => byHabit.get(String(h._id))?.has(today)).length;
  const { current, longest } = overallStreaks(activeDays, today);
  return { today, doneToday, scheduledToday: due.length, currentStreak: current, longestStreak: longest };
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
  const [grouped, allHabits, ghDays] = await Promise.all([
    db.collection('checkins').aggregate(heatmapPipeline(user._id, year, habitId)).toArray(),
    habitsRepo.listAll(user._id),
    githubDaysRepo.forYear(user._id, year),
  ]);
  const habits = habitId ? allHabits.filter((h) => String(h._id) === String(habitId)) : allHabits;
  const completedOn = new Map(grouped.map((g) => [g._id, g.completed]));
  const githubOn = new Map(ghDays.map((g) => [g.date, g.count]));

  // "scheduled" is easier and clearer in JavaScript than in the pipeline: at most 366 days x a few habits.
  const days = [];
  let activeDays = 0;
  const total = daysInYear(year);
  for (let i = 0, d = `${year}-01-01`; i < total; i++, d = addDays(d, 1)) {
    const future = d > today;
    const scheduled = future ? 0 : habits.filter((h) => isScheduled(h, d)).length;
    const completed = completedOn.get(d) ?? 0;
    const level = heatLevel(completed, scheduled);
    if (level > 0) activeDays++;
    days.push({ date: d, completed, scheduled, level, githubCount: githubOn.get(d) ?? 0 });
  }
  const thisYear = Number(today.slice(0, 4));
  const daysSoFar = year < thisYear ? total : year > thisYear ? 0 : daysBetween(`${year}-01-01`, today) + 1;
  return { year, activeDays, daysSoFar, days };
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
