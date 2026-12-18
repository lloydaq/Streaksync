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
