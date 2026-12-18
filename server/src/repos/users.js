// All MongoDB queries for the users collection live here (CRUD + projection).
import { getDb } from '../db.js';

const users = () => getDb().collection('users');

// Projection: fields we are happy to send to the browser.
export const PUBLIC_USER = { login: 1, name: 1, avatarUrl: 1, timezone: 1, isDemo: 1, publicProfile: 1, createdAt: 1 };

export const findUserById = (id) => users().findOne({ _id: id });
export const findUserByLogin = (login) => users().findOne({ login });
export const findUsersByIds = (ids) => users().find({ _id: { $in: ids } }, { projection: PUBLIC_USER }).toArray();

// Called after GitHub sign-in: create the user the first time, update name/avatar after that.
// We match on githubId (a number that never changes); the login can be renamed on GitHub.
export async function upsertGithubUser(gh, defaultTimezone) {
  const now = new Date();
  return users().findOneAndUpdate(
    { githubId: gh.id },
    {
      $set: { login: gh.login, name: gh.name || gh.login, avatarUrl: gh.avatar_url, updatedAt: now },
      $setOnInsert: { githubId: gh.id, timezone: defaultTimezone, tokenVersion: 0, isDemo: false, createdAt: now },
    },
    { upsert: true, returnDocument: 'after' },
  );
}

// fields: already validated (timezone, publicProfile).
export const updateMe = (id, fields) =>
  users().findOneAndUpdate({ _id: id }, { $set: { ...fields, updatedAt: new Date() } }, { returnDocument: 'after', projection: PUBLIC_USER });

export const bumpTokenVersion = (id) => users().updateOne({ _id: id }, { $inc: { tokenVersion: 1 } });

export const setLastGithubSync = (id, at) => users().updateOne({ _id: id }, { $set: { lastGithubSyncAt: at } });

// The numeric ids of the GitHub accounts someone follows, saved at sign-in for friend suggestions.
// Never part of PUBLIC_USER: who you follow on GitHub stays on the server.
export const setGithubFollowing = (id, githubIds) => users().updateOne({ _id: id }, { $set: { githubFollowing: githubIds } });

// ---------- Friend suggestions ----------
// Public users the viewer is linked to on GitHub, either way round: the viewer follows their
// githubId, or their githubFollowing holds the viewer's githubId (the { githubFollowing: 1 }
// multikey index serves that one). Only githubId comes back, to tell the two cases apart.
export async function findGithubLinked(viewer, limit) {
  const either = [];
  if (viewer.githubFollowing?.length) either.push({ githubId: { $in: viewer.githubFollowing } });
  if (typeof viewer.githubId === 'number') either.push({ githubFollowing: viewer.githubId });
  if (!either.length) return []; // demo users have neither
  return users().find({ publicProfile: true, _id: { $ne: viewer._id }, $or: either }, { projection: { githubId: 1 } })
    .limit(limit).toArray();
}

// The card fields (plus the time zone, for their streak) of whichever of these ids are public.
export const findPublicUsersByIds = (ids) =>
  users().find({ _id: { $in: ids }, publicProfile: true }, { projection: { login: 1, name: 1, avatarUrl: 1, timezone: 1 } }).toArray();

// User search (the "find people" box). Only public profiles, never the person searching.
// q is typed by the user, so every regex metacharacter is escaped: "." must match a dot, not anything.
export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function searchPublicUsers(q, excludeId, limit) {
  const prefix = escapeRegex(q);
  const base = { publicProfile: true, _id: { $ne: excludeId } };
  const projection = { login: 1, name: 1, avatarUrl: 1 };
  // Two queries so login matches come first: someone typing "ann" most likely means the login "ann...".
  const byLogin = await users().find({ ...base, login: { $regex: `^${prefix}`, $options: 'i' } }, { projection })
    .sort({ login: 1 }).limit(limit).toArray();
  if (byLogin.length >= limit) return byLogin;
  // Then names: the whole name starts with q, or any word in it does ("lee" finds "Ann Lee").
  const byName = await users().find(
    { ...base, _id: { $nin: [excludeId, ...byLogin.map((u) => u._id)] }, name: { $regex: `(^|\\s)${prefix}`, $options: 'i' } },
    { projection },
  ).sort({ login: 1 }).limit(limit - byLogin.length).toArray();
  return [...byLogin, ...byName];
}
