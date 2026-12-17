// Talks to GitHub in exactly two places: the sign-in exchange and the contributions sync.
// Scope is read:user only. StreakSync never reads code.
import { addDays, todayIn } from '../../../shared/dates.js';
import { config } from '../config.js';
import * as githubDaysRepo from '../repos/githubDays.js';
import * as habitsRepo from '../repos/habits.js';
import { setLastGithubSync } from '../repos/users.js';
import { getDb } from '../db.js';

const UA = 'StreakSync-student-project';

export function authorizeUrl(state) {
  const u = new URL('https://github.com/login/oauth/authorize');
  u.searchParams.set('client_id', config.github.clientId);
  u.searchParams.set('redirect_uri', config.github.callbackUrl);
  u.searchParams.set('scope', 'read:user');
  u.searchParams.set('state', state);
  u.searchParams.set('allow_signup', 'true');
  return u.toString();
}

// Swap the one-time ?code for an access token (server to server; the secret never reaches the browser).
export async function exchangeCode(code) {
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': UA },
    body: JSON.stringify({
      client_id: config.github.clientId,
      client_secret: config.github.clientSecret,
      code,
      redirect_uri: config.github.callbackUrl,
    }),
  });
  const body = await res.json();
  if (!res.ok || body.error || !body.access_token) {
    throw new Error(`GitHub token exchange failed: ${body.error_description || body.error || res.status}`);
  }
  return body.access_token;
}

// Who signed in? GitHub's docs say to check this after every sign-in.
export async function fetchGithubUser(token) {
  const res = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': UA },
  });
  if (!res.ok) throw new Error(`GitHub /user failed: ${res.status}`);
  return res.json();
}

const CONTRIBUTIONS_QUERY = `
query Contributions($from: DateTime!, $to: DateTime!) {
  viewer {
    contributionsCollection(from: $from, to: $to) {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

// One GitHub GraphQL call returns a count for every day of the last year.
export async function fetchContributions(token, lookbackDays = 365) {
  const to = new Date();
  const from = new Date(to.getTime() - lookbackDays * 86_400_000);
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': UA },
    body: JSON.stringify({ query: CONTRIBUTIONS_QUERY, variables: { from: from.toISOString(), to: to.toISOString() } }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL failed: ${res.status}`);
  const body = await res.json();
  if (body.errors) throw new Error(`GitHub GraphQL error: ${body.errors[0].message}`);
  return body.data.viewer.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
}

// Make sure the user has one automatic "GitHub contributions" habit.
export async function ensureGithubHabit(user) {
  const existing = await habitsRepo.findGithubHabit(user._id);
  if (existing) return existing;
  const today = todayIn(user.timezone);
  return habitsRepo.insertHabit({
    userId: user._id,
    title: 'GitHub contributions',
    description: 'Ticks itself when you make at least 1 contribution',
    icon: 'github',
    color: '#39d353',
    type: 'github',
    schedule: { kind: 'daily', days: [] },
    githubMinContributions: 1,
    startDate: addDays(today, -364),
    archivedOn: null,
    order: await habitsRepo.nextOrder(user._id),
    challengeId: null,
    createdAt: new Date(),
  });
}

// Save the days, then tick or untick the GitHub habit to match them.
// Exported separately from the network call so the tests can run it with fake days.
export async function applyContributionDays(user, days) {
  const today = todayIn(user.timezone);
  const list = days.filter((d) => d.date <= today);
  const now = new Date();
  await githubDaysRepo.upsertMany(user._id, list, now);

  const habit = await habitsRepo.findGithubHabit(user._id);
  if (habit) {
    const ops = list.filter((d) => d.date >= habit.startDate).map((d) =>
      d.contributionCount >= habit.githubMinContributions
        ? {
            updateOne: {
              filter: { habitId: habit._id, date: d.date },
              update: { $set: { value: d.contributionCount }, $setOnInsert: { userId: user._id, source: 'github', createdAt: now } },
              upsert: true,
            },
          }
        : { deleteOne: { filter: { habitId: habit._id, date: d.date } } });
    if (ops.length) await getDb().collection('checkins').bulkWrite(ops, { ordered: false });
  }
  await setLastGithubSync(user._id, now);
  return list.length;
}
