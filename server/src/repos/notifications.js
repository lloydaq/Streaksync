// All MongoDB queries for the notifications collection. Today there is one kind: "follow",
// one document per follower ({ userId: who is told, actorId: who followed }).
import { getDb } from '../db.js';

const notifications = () => getDb().collection('notifications');

// Someone started following userId. Upsert on the unique { userId, type, actorId } index, so
// following, unfollowing and following again never stacks up notifications: once you've seen
// that someone followed you, following you again is not news. (A race loses with 11000: fine.)
export async function addFollow(userId, actorId, now = new Date()) {
  try {
    await notifications().updateOne(
      { userId, type: 'follow', actorId },
      { $setOnInsert: { createdAt: now, readAt: null } },
      { upsert: true },
    );
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
}

// They stopped following: take back the notification if it hasn't been seen yet, so an unfollow
// right after a follow leaves no trace. A seen one stays, but the list hides it while the follow is gone.
export const removeUnreadFollow = (userId, actorId) => notifications().deleteOne({ userId, type: 'follow', actorId, readAt: null });

export const countUnread = (userId) => notifications().countDocuments({ userId, readAt: null });

// Marks read what the person has seen: everything up to `upTo` (the newest one their list showed),
// so a notification that arrives a moment later stays unread.
export async function markRead(userId, upTo, now = new Date()) {
  const r = await notifications().updateMany({ userId, readAt: null, createdAt: { $lte: upTo } }, { $set: { readAt: now } });
  return r.modifiedCount;
}

// Newest first, only for follows that still stand, joined to the person who followed.
// The { userId: 1, createdAt: -1 } index serves the $match + $sort; the follow check uses the
// unique { followerId, followeeId } index of follows.
export function listPipeline(userId, limit) {
  return [
    { $match: { userId } },
    { $sort: { createdAt: -1 } },
    {
      $lookup: {
        from: 'follows', localField: 'actorId', foreignField: 'followerId', as: 'still',
        pipeline: [{ $match: { followeeId: userId } }, { $limit: 1 }, { $project: { _id: 1 } }],
      },
    },
    { $match: { still: { $ne: [] } } },
    { $limit: limit },
    {
      $lookup: {
        from: 'users', localField: 'actorId', foreignField: '_id', as: 'actor',
        pipeline: [{ $project: { login: 1, name: 1, avatarUrl: 1, publicProfile: 1 } }],
      },
    },
    { $unwind: '$actor' }, // drops one whose follower no longer exists
    { $project: { still: 0 } },
  ];
}

export const list = (userId, limit) => notifications().aggregate(listPipeline(userId, limit)).toArray();
