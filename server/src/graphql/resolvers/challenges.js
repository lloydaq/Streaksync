// Challenges: the List API, the Create API (with input validation) and join by invite code.
// A challenge is a shared daily habit with a start and end date. Joining one adds a normal habit
// to your list, so progress reuses the same check-ins, streaks and heatmap.
import { GraphQLError } from 'graphql';
import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { addDays, todayIn } from '../../../../shared/dates.js';
import { challengeInput } from '../../validation/schemas.js';
import * as challengesRepo from '../../repos/challenges.js';
import * as habitsRepo from '../../repos/habits.js';
import * as checkinsRepo from '../../repos/checkins.js';
import { findUserById } from '../../repos/users.js';
import { leaderboard } from '../../services/stats.js';
import { status, daysLeft, makeInviteCode } from '../../services/challenges.js';

function requireUser(ctx) {
  if (!ctx.user) throw new GraphQLError('Sign in first', { extensions: { code: 'UNAUTHENTICATED' } });
  return ctx.user;
}

// Throw one error that carries every field problem, so the form can show each under its input.
function badInput(message, fields) {
  return new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', fields } });
}

const myEntry = (ch, user) => ch.participants.find((p) => String(p.userId) === String(user._id));

// ---------- Queries ----------
export async function challengeList(_p, { status: wanted, mine = true }, ctx) {
  const user = requireUser(ctx);
  const today = todayIn(user.timezone);
  const list = mine ? await challengesRepo.listForUser(user._id) : await challengesRepo.listAll();
  return wanted ? list.filter((ch) => status(ch, today) === wanted) : list;
}

export async function challenge(_p, { id }, ctx) {
  requireUser(ctx);
  if (!ObjectId.isValid(id)) return null;
  return challengesRepo.findById(new ObjectId(id));
}

// ---------- Mutations ----------
export async function challengeAdd(_p, { challenge: input }, ctx) {
  const user = requireUser(ctx);
  const today = todayIn(user.timezone);

  // Input validation: zod checks the shape, then we check the dates against "today".
  const parsed = challengeInput.safeParse(input);
  const fields = {};
  if (!parsed.success) {
    for (const [k, v] of Object.entries(z.flattenError(parsed.error).fieldErrors)) fields[k] = v[0];
  }
  const start = input.startDate;
  if (!fields.startDate && start < today) fields.startDate = 'The start date cannot be in the past';
  if (!fields.startDate && start > addDays(today, 30)) fields.startDate = 'Start within the next 30 days';
  if (Object.keys(fields).length) throw badInput('Please fix the highlighted fields', fields);

  const data = parsed.data;
  const challengeId = new ObjectId();
  const now = new Date();
  const habit = await habitsRepo.insertHabit({
    userId: user._id,
    title: data.habitTitle,
    description: `Challenge: ${data.title}`,
    icon: data.habitIcon || 'flame',
    color: '#39d353',
    type: 'manual',
    schedule: { kind: 'daily', days: [] },
    startDate: data.startDate,
    archivedOn: null,
    order: await habitsRepo.nextOrder(user._id),
    challengeId,
    createdAt: now,
  });

  const doc = {
    _id: challengeId,
    title: data.title,
    description: data.description || '',
    ownerId: user._id,
    habitTemplate: { title: data.habitTitle, icon: data.habitIcon || 'flame', schedule: { kind: 'daily', days: [] } },
    startDate: data.startDate,
    endDate: addDays(data.startDate, data.durationDays - 1),
    durationDays: data.durationDays,
    maxParticipants: 50,
    participants: [{ userId: user._id, habitId: habit._id, joinedAt: now }],
    createdAt: now,
  };
  // The invite code has a unique index. If two codes ever collide, try again with a new one.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await challengesRepo.insertChallenge({ ...doc, inviteCode: makeInviteCode() });
    } catch (err) {
      if (err.code !== 11000) {
        await habitsRepo.deleteHabit(habit._id);
        throw err;
      }
    }
  }
  await habitsRepo.deleteHabit(habit._id);
  throw new GraphQLError('Could not create an invite code, try again');
}

export async function challengeJoin(_p, { inviteCode }, ctx) {
  const user = requireUser(ctx);
  const today = todayIn(user.timezone);
  const code = inviteCode.trim().toUpperCase();
  const ch = await challengesRepo.findByInviteCode(code);
  if (!ch) throw badInput('No challenge has that code', { inviteCode: 'No challenge has that code' });
  if (myEntry(ch, user)) return ch; // already in: joining twice is harmless
  if (today > ch.endDate) throw badInput('That challenge has ended', { inviteCode: 'That challenge has ended' });

  const habit = await habitsRepo.insertHabit({
    userId: user._id,
    title: ch.habitTemplate.title,
    description: `Challenge: ${ch.title}`,
    icon: ch.habitTemplate.icon,
    color: '#39d353',
    type: 'manual',
    schedule: ch.habitTemplate.schedule,
    startDate: ch.startDate > today ? ch.startDate : today,
    archivedOn: null,
    order: await habitsRepo.nextOrder(user._id),
    challengeId: ch._id,
    createdAt: new Date(),
  });
  const r = await challengesRepo.addParticipant({ inviteCode: code, today, userId: user._id, habitId: habit._id });
  if (r.matchedCount === 0) {
    await habitsRepo.deleteHabit(habit._id); // undo: it ended, it is full, or we joined in another tab
    throw badInput('Could not join: the challenge is full or has ended', { inviteCode: 'The challenge is full or has ended' });
  }
  return challengesRepo.findById(ch._id);
}

// ---------- Field resolvers (derived numbers, from the viewer's "today") ----------
export const ChallengeFields = {
  id: (ch) => String(ch._id),
  owner: (ch) => findUserById(ch.ownerId),
  habitTitle: (ch) => ch.habitTemplate?.title ?? ch.title,
  status: (ch, _a, ctx) => status(ch, todayIn(ctx.user.timezone)),
  daysLeft: (ch, _a, ctx) => daysLeft(ch, todayIn(ctx.user.timezone)),
  participantCount: (ch) => ch.participants.length,
  isMember: (ch, _a, ctx) => Boolean(myEntry(ch, ctx.user)),
  inviteCode: (ch, _a, ctx) => (myEntry(ch, ctx.user) ? ch.inviteCode : null),
  async myProgress(ch, _a, ctx) {
    const me = myEntry(ch, ctx.user);
    return me ? checkinsRepo.countForHabitBetween(me.habitId, ch.startDate, ch.endDate) : null;
  },
  // The leaderboard: one aggregation, then "done today" for each person in their own time zone.
  async participants(ch) {
    const rows = await leaderboard(ch._id);
    return Promise.all(
      rows.filter((r) => r.user).map(async (r) => ({
        user: r.user,
        progressDays: r.progressDays,
        doneToday: await checkinsRepo.existsOn(r.habitId, todayIn(r.user.timezone ?? 'Asia/Kolkata')),
      })),
    );
  },
};
