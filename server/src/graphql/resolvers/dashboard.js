import { GraphQLError } from 'graphql';
import { ObjectId } from 'mongodb';
import * as stats from '../../services/stats.js';
import { findOwned } from '../../repos/habits.js';

function requireUser(ctx) {
  if (!ctx.user) throw new GraphQLError('Sign in first', { extensions: { code: 'UNAUTHENTICATED' } });
  return ctx.user;
}

export function dashboard(_p, _a, ctx) {
  return stats.dashboard(requireUser(ctx));
}

export async function heatmap(_p, { year, habitId }, ctx) {
  const user = requireUser(ctx);
  if (year < 2000 || year > 2100) {
    throw new GraphQLError('Year must be between 2000 and 2100', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  let hid = null;
  if (habitId) {
    if (!ObjectId.isValid(habitId) || !(await findOwned(new ObjectId(habitId), user._id))) {
      throw new GraphQLError('Habit not found', { extensions: { code: 'NOT_FOUND' } });
    }
    hid = new ObjectId(habitId);
  }
  return stats.heatmap(user, year, hid);
}
