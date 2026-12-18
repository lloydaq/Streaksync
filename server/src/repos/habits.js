import { getDb } from '../db.js';

const habits = () => getDb().collection('habits');

// Every query filters by userId, so nobody can read or change someone else's habit by guessing an id.
export const listActive = (userId) =>
  habits().find({ userId, archivedOn: null }).sort({ order: 1, createdAt: 1 }).toArray();

// Includes archived habits: the heatmap and streaks still need their history.
export const listAll = (userId) => habits().find({ userId }).toArray();

export const findOwned = (id, userId) => habits().findOne({ _id: id, userId });

export const findGithubHabit = (userId) => habits().findOne({ userId, type: 'github', archivedOn: null });

export async function nextOrder(userId) {
  const last = await habits().find({ userId }).sort({ order: -1 }).limit(1).project({ order: 1 }).next();
  return (last?.order ?? -1) + 1;
}

export async function insertHabit(doc) {
  const r = await habits().insertOne(doc);
  return { _id: r.insertedId, ...doc };
}

export const archive = (id, userId, today) =>
  habits().updateOne({ _id: id, userId, archivedOn: null }, { $set: { archivedOn: today } });

export const deleteHabit = (id) => habits().deleteOne({ _id: id });

export const updateHabit = (id, userId, set) =>
  habits().findOneAndUpdate({ _id: id, userId }, { $set: set }, { returnDocument: 'after' });

// One bulkWrite: habit i in the list gets order i. The userId in every filter means a list
// with someone else's id changes nothing for them.
export const setOrder = (userId, ids) =>
  habits().bulkWrite(ids.map((_id, order) => ({ updateOne: { filter: { _id, userId }, update: { $set: { order } } } })), { ordered: false });
