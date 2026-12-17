import { getDb } from '../db.js';

const checkins = () => getDb().collection('checkins');

// PUT semantics: "habit X is done on day D". Upsert on the unique { habitId, date } index,
// so sending it twice can never create two documents. Returns true if it was newly created.
export async function upsertCheckin({ habitId, userId, date, source = 'manual', value }) {
  const r = await checkins().updateOne(
    { habitId, date },
    { $setOnInsert: { userId, source, createdAt: new Date(), ...(value !== undefined && { value }) } },
    { upsert: true },
  );
  return r.upsertedCount === 1;
}

export const deleteCheckin = (habitId, date) => checkins().deleteOne({ habitId, date });

// Projection: we only need habitId and date to work out streaks.
export const datesForUser = (userId) =>
  checkins().find({ userId }, { projection: { _id: 0, habitId: 1, date: 1 } }).toArray();

export const countForHabitBetween = (habitId, from, to) =>
  checkins().countDocuments({ habitId, date: { $gte: from, $lte: to } });

export const existsOn = async (habitId, date) => (await checkins().countDocuments({ habitId, date }, { limit: 1 })) > 0;

// A cursor (not an array): the CSV export streams it row by row.
export const cursorForUser = (userId) =>
  checkins().find({ userId }, { projection: { _id: 0, habitId: 1, date: 1, source: 1, value: 1, createdAt: 1 } }).sort({ date: 1 });
