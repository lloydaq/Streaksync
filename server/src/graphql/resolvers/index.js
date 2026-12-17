import { GraphQLError } from 'graphql';
import { LocalDate, DateTime } from '../scalars.js';
import * as about from './about.js';
import * as dashboard from './dashboard.js';
import * as challenges from './challenges.js';
import { userStreaks } from '../../services/stats.js';

// Every resolver except "about" starts with requireUser(ctx).
export function requireUser(ctx) {
  if (!ctx.user) throw new GraphQLError('Sign in first', { extensions: { code: 'UNAUTHENTICATED' } });
  return ctx.user;
}

// Work out a user's streaks once per request, even if many fields ask for them.
function streaksFor(user, ctx) {
  const key = `streaks:${user._id}`;
  if (!ctx.cache.has(key)) ctx.cache.set(key, userStreaks(user));
  return ctx.cache.get(key);
}

export const resolvers = {
  LocalDate,
  DateTime,
  Query: {
    about: about.about,
    me: (_p, _a, ctx) => requireUser(ctx),
    dashboard: dashboard.dashboard,
    heatmap: dashboard.heatmap,
    challengeList: challenges.challengeList,
    challenge: challenges.challenge,
  },
  Mutation: {
    setAboutMessage: about.setAboutMessage,
    challengeAdd: challenges.challengeAdd,
    challengeJoin: challenges.challengeJoin,
  },
  User: {
    id: (u) => String(u._id),
    timezone: (u) => u.timezone ?? 'Asia/Kolkata',
    currentStreak: async (u, _a, ctx) => (await streaksFor(u, ctx)).currentStreak,
    longestStreak: async (u, _a, ctx) => (await streaksFor(u, ctx)).longestStreak,
    doneToday: async (u, _a, ctx) => (await streaksFor(u, ctx)).doneToday,
  },
  Challenge: challenges.ChallengeFields,
};
