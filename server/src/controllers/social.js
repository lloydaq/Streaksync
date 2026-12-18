// Following people: follow / unfollow, the follower lists, the Today "Following" card, search and suggestions.
// The privacy rule everywhere: a user is visible to you if their profile is public, or it is you.
import { findUserByLogin, searchPublicUsers } from '../repos/users.js';
import * as followsRepo from '../repos/follows.js';
import * as notificationsRepo from '../repos/notifications.js';
import { userStreaks } from '../services/stats.js';
import { suggestionsFor } from '../services/suggestions.js';
import { HttpError } from '../errors.js';
import { bus } from '../events/index.js';

const LIST_LIMIT = 100;
const CARD_LIMIT = 50;
const SEARCH_LIMIT = 10;

const sameUser = (a, b) => Boolean(a && b) && String(a._id) === String(b._id);
export const isVisible = (user, viewer) => Boolean(user) && (user.publicProfile === true || sameUser(user, viewer));

// A private profile and an unknown login get the same 404, so nobody can find out who uses StreakSync.
const hiddenProfile = () => new HttpError(404, 'NOT_FOUND', 'This profile is private or does not exist');

export async function findVisibleUser(login, viewer) {
  const user = await findUserByLogin(login);
  if (!isVisible(user, viewer)) throw hiddenProfile();
  return user;
}

const card = (u) => ({ id: String(u._id), login: u.login, name: u.name ?? null, avatarUrl: u.avatarUrl ?? null });

// The follow numbers on a profile. Counts include everyone (a count gives nobody away);
// the two flags are about the viewer, so they are false when signed out or on your own profile.
export async function followSummary(owner, viewer) {
  const mutual = viewer && !sameUser(owner, viewer);
  const [followerCount, followingCount, isFollowing, followsYou] = await Promise.all([
    followsRepo.countFollowers(owner._id),
    followsRepo.countFollowing(owner._id),
    mutual ? followsRepo.isFollowing(viewer._id, owner._id) : false,
    mutual ? followsRepo.isFollowing(owner._id, viewer._id) : false,
  ]);
  return { followerCount, followingCount, isFollowing, followsYou };
}

// The follow has already happened by the time we notify, so a notification that fails to save
// is logged and the follow still succeeds.
async function tellThem(fn) {
  try {
    await fn();
  } catch (err) {
    console.warn('[notifications] could not save:', err.message);
  }
}

// PUT /api/me/following/:login   Idempotent: following twice is still one follow.
export async function follow(req, res) {
  const target = await findUserByLogin(req.valid.params.login);
  if (sameUser(target, req.user)) throw new HttpError(400, 'CANNOT_FOLLOW_SELF', "You can't follow yourself");
  if (!isVisible(target, req.user)) throw hiddenProfile();
  const created = await followsRepo.follow(req.user._id, target._id);
  if (created) {
    bus.emit('user:followed', { user: req.user, target });
    await tellThem(() => notificationsRepo.addFollow(target._id, req.user._id));
  }
  res.json({ following: true, followerCount: await followsRepo.countFollowers(target._id) });
}

// DELETE /api/me/following/:login   Idempotent, and it works even if they went private since:
// you can always stop following someone. But for a private profile you were NOT following, the
// answer is the same 404 as an unknown login: otherwise DELETE would tell anyone signed in which
// logins exist, which the profile page is careful never to do.
export async function unfollow(req, res) {
  const target = await findUserByLogin(req.valid.params.login);
  const removed = target ? await followsRepo.unfollow(req.user._id, target._id) : false;
  if (!target || (!isVisible(target, req.user) && !removed)) throw hiddenProfile();
  if (removed) {
    bus.emit('user:unfollowed', { user: req.user, target });
    await tellThem(() => notificationsRepo.removeUnreadFollow(target._id, req.user._id));
  }
  res.json({ following: false, followerCount: await followsRepo.countFollowers(target._id) });
}

// GET /api/me/following   The Today "Following" card: the people you follow who are still public,
// with their streaks worked out in their own time zone. Longest current streak first.
export async function myFollowing(req, res) {
  const { users } = await followsRepo.listVisible('following', req.user._id, null, CARD_LIMIT);
  const ids = users.map((u) => u._id);
  const [streaks, followsYou] = await Promise.all([
    Promise.all(users.map(userStreaks)),
    followsRepo.followersAmong(req.user._id, ids),
  ]);
  const rows = users.map((u, i) => ({ ...card(u), ...streaks[i], followsYou: followsYou.has(String(u._id)) }));
  rows.sort((a, b) => b.currentStreak - a.currentStreak || a.login.localeCompare(b.login));
  res.json(rows);
}

// GET /api/public/users/:login/followers  and  .../following   (sign-in optional)
// Only people the viewer may see are listed; `hidden` says how many private ones were left out.
export const followers = (req, res) => listPeople('followers', req, res);
export const following = (req, res) => listPeople('following', req, res);

async function listPeople(side, req, res) {
  const owner = await findVisibleUser(req.valid.params.login, req.user);
  const viewerId = req.user?._id ?? null;
  const { users, hidden } = await followsRepo.listVisible(side, owner._id, viewerId, LIST_LIMIT);
  const ids = users.map((u) => u._id);
  const [streaks, followed] = await Promise.all([
    Promise.all(users.map(userStreaks)),
    viewerId ? followsRepo.followedAmong(viewerId, ids) : new Set(),
  ]);
  res.json({
    users: users.map((u, i) => ({
      ...card(u),
      currentStreak: streaks[i].currentStreak,
      isFollowing: followed.has(String(u._id)),
      isYou: sameUser(u, req.user),
    })),
    hidden,
  });
}

// GET /api/users/search?q=   Public profiles whose login or name starts with q (logins first).
export async function search(req, res) {
  const found = await searchPublicUsers(req.valid.query.q, req.user._id, SEARCH_LIMIT);
  const followed = await followsRepo.followedAmong(req.user._id, found.map((u) => u._id));
  res.json(found.map((u) => ({ ...card(u), isFollowing: followed.has(String(u._id)) })));
}

// GET /api/me/suggestions   "Find friends": up to 20 public people you don't follow yet, each with
// the reason they were suggested (they follow you, GitHub, a shared challenge, people you follow).
export async function suggestions(req, res) {
  res.json(await suggestionsFor(req.user));
}
