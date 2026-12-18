import { getDb } from '../db.js';

const challenges = () => getDb().collection('challenges');

export const findById = (id) => challenges().findOne({ _id: id });
export const findByInviteCode = (inviteCode) => challenges().findOne({ inviteCode });

export const listForUser = (userId) =>
  challenges().find({ 'participants.userId': userId }).sort({ endDate: -1 }).toArray();

// The challenges someone is in, newest end date first, with only what friend suggestions need.
export const recentForUser = (userId, limit) =>
  challenges().find({ 'participants.userId': userId }, { projection: { title: 1, endDate: 1, 'participants.userId': 1 } })
    .sort({ endDate: -1 }).limit(limit).toArray();

export const listAll = () => challenges().find({}).sort({ endDate: -1 }).limit(50).toArray();

export async function insertChallenge(doc) {
  const r = await challenges().insertOne(doc);
  return { _id: r.insertedId, ...doc };
}

// Join in ONE atomic update: the filter checks "not ended, not full, not already in",
// so two people joining at the same moment can never go over the limit.
export const addParticipant = ({ inviteCode, today, userId, habitId }) =>
  challenges().updateOne(
    {
      inviteCode,
      endDate: { $gte: today },
      'participants.userId': { $ne: userId },
      $expr: { $lt: [{ $size: '$participants' }, '$maxParticipants'] },
    },
    { $push: { participants: { userId, habitId, joinedAt: new Date() } } },
  );
