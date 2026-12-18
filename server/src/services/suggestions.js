// Friend suggestions (GET /api/me/suggestions): people you might want to follow, each with one reason.
// Each source is a small bounded query that names people and why; they are merged keeping each
// person's strongest reason, then only public people you don't follow yet are kept.
import * as followsRepo from '../repos/follows.js';
import * as challengesRepo from '../repos/challenges.js';
import { findGithubLinked, findPublicUsersByIds } from '../repos/users.js';
import { userStreaks } from './stats.js';

export const MAX_SUGGESTIONS = 20;
const SOURCE_LIMIT = 200; // no source ever returns more people than this
const CHALLENGE_LIMIT = 20;
const POPULAR_BELOW = 8; // only pad with popular people when the personal reasons found fewer than this
const MUTUAL_CAP = 6; // past 6 shared people, more of them doesn't make someone a better suggestion

const reason = (kind, score, text) => ({ kind, score, text });

// "Followed by Ann", "Followed by Ann and 1 other", "Followed by Ann and 4 others".
export const mutualText = (name, n) =>
  n === 1 ? `Followed by ${name}` : `Followed by ${name} and ${n - 1} ${n === 2 ? 'other' : 'others'}`;

// Each source returns [id, reason] pairs.
async function followsYou(viewer) {
  const ids = await followsRepo.followerIds(viewer._id, SOURCE_LIMIT);
  return ids.map((id) => [id, reason('follows-you', 50, 'Follows you')]);
}

async function github(viewer) {
  const mine = new Set(viewer.githubFollowing ?? []);
  const linked = await findGithubLinked(viewer, SOURCE_LIMIT);
  // If it goes both ways, "you follow them" is the one that means more to you.
  return linked.map((u) => [u._id, reason('github', 40, mine.has(u.githubId) ? 'You follow them on GitHub' : 'Follows you on GitHub')]);
}

// The newest challenge comes first, so someone in several challenges with you gets the latest title.
async function challenges(viewer) {
  const list = await challengesRepo.recentForUser(viewer._id, CHALLENGE_LIMIT);
  const found = new Map();
  for (const ch of list) {
    for (const { userId } of ch.participants) {
      const key = String(userId);
      if (found.has(key) || found.size >= SOURCE_LIMIT) continue;
      found.set(key, [userId, reason('challenge', 30, `In ${ch.title} with you`)]);
    }
  }
  return [...found.values()];
}

// Only the people you follow who are public count as "via": naming a private one ("Followed by Sam")
// would show who they follow, which their private profile hides.
async function mutual(viewer) {
  const { users: followed } = await followsRepo.listVisible('following', viewer._id, null, SOURCE_LIMIT);
  if (!followed.length) return [];
  const recency = new Map(followed.map((u, i) => [String(u._id), i])); // 0 = the one you followed last
  const groups = await followsRepo.friendsOfFriends(viewer._id, followed.map((u) => u._id), SOURCE_LIMIT);
  return groups.map(({ _id, n, via }) => {
    const first = followed[Math.min(...via.map((id) => recency.get(String(id))))];
    return [_id, reason('mutual', 10 + 5 * Math.min(n, MUTUAL_CAP), mutualText(first.name ?? first.login, n))];
  });
}

async function popular(excludeIds) {
  const rows = await followsRepo.popular(excludeIds, SOURCE_LIMIT);
  return rows.map((r) => [r._id, reason('popular', 0, 'Popular on StreakSync')]);
}

// Keep each person's strongest reason. Sources are added strongest kind first and a tie never
// replaces, so equal scores (mutual with 6 shared people vs GitHub) keep the stronger kind.
function merge(viewer, sources) {
  const best = new Map();
  for (const pairs of sources) {
    for (const [id, r] of pairs) {
      const key = String(id);
      if (key === String(viewer._id)) continue;
      if (!best.has(key) || r.score > best.get(key).reason.score) best.set(key, { id, reason: r });
    }
  }
  return [...best.values()];
}

// Only public people, and never anyone the viewer already follows (checked here against every
// follow, not just the ones the sources looked at). Returns [{ user, reason }].
async function keepSuggestable(viewer, entries) {
  const ids = entries.map((e) => e.id);
  if (!ids.length) return [];
  const [users, followed] = await Promise.all([findPublicUsersByIds(ids), followsRepo.followedAmong(viewer._id, ids)]);
  const byId = new Map(users.map((u) => [String(u._id), u]));
  return entries
    .filter((e) => byId.has(String(e.id)) && !followed.has(String(e.id)))
    .map((e) => ({ user: byId.get(String(e.id)), reason: e.reason }));
}

export async function suggestionsFor(viewer) {
  const personal = merge(viewer, await Promise.all([followsYou(viewer), github(viewer), challenges(viewer), mutual(viewer)]));
  let people = await keepSuggestable(viewer, personal);
  if (people.length < POPULAR_BELOW) {
    const extra = merge(viewer, [await popular([viewer._id, ...personal.map((e) => e.id)])]);
    people = [...people, ...(await keepSuggestable(viewer, extra))];
  }

  // Pick the top 20 by score first (a stable sort, so popular people stay in follower-count order),
  // then work out streaks for just those 20 and put them in their final order.
  const top = people.sort((a, b) => b.reason.score - a.reason.score).slice(0, MAX_SUGGESTIONS);
  const streaks = await Promise.all(top.map((p) => userStreaks(p.user)));
  return top
    .map((p, i) => ({ ...p, currentStreak: streaks[i].currentStreak }))
    .sort((a, b) => b.reason.score - a.reason.score || b.currentStreak - a.currentStreak || a.user.login.localeCompare(b.user.login))
    .map(({ user: u, reason: r, currentStreak }) => ({
      id: String(u._id), login: u.login, name: u.name ?? null, avatarUrl: u.avatarUrl ?? null,
      currentStreak, reason: { kind: r.kind, text: r.text },
    }));
}
