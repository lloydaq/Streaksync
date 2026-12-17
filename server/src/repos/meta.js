import { getDb } from '../db.js';

// The textbook's About API keeps one message in the database.
const DEFAULT = 'StreakSync v1.0: a GitHub-style habit tracker built with the MERN stack.';

export async function getAbout() {
  const doc = await getDb().collection('meta').findOne({ _id: 'about' });
  return doc?.message ?? DEFAULT;
}

export async function setAbout(message) {
  await getDb().collection('meta').updateOne({ _id: 'about' }, { $set: { message } }, { upsert: true });
  return message;
}
