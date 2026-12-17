import { getDb } from '../db.js';

const days = () => getDb().collection('github_days');

export function upsertMany(userId, list, now = new Date()) {
  if (!list.length) return null;
  return days().bulkWrite(
    list.map((d) => ({
      updateOne: {
        filter: { userId, date: d.date },
        update: { $set: { count: d.contributionCount, syncedAt: now } },
        upsert: true,
      },
    })),
    { ordered: false },
  );
}

export const forYear = (userId, year) =>
  days().find({ userId, date: { $gte: `${year}-01-01`, $lte: `${year}-12-31` } }, { projection: { _id: 0, date: 1, count: 1 } }).toArray();
