// All MongoDB queries for the follows collection: one document per "A follows B".
import { getDb } from '../db.js';

const follows = () => getDb().collection('follows');

// PUT semantics: "A follows B". Upsert on the unique { followerId, followeeId } index, so following
// twice never creates two documents. Two requests at the same moment can both try to insert;
// the loser gets a duplicate-key error (11000), which just means "already following".
export async function follow(followerId, followeeId) {
  try {
    const r = await follows().updateOne(
      { followerId, followeeId },
      { $setOnInsert: { createdAt: new Date() } },
      { upsert: true },
    );
    return r.upsertedCount === 1;
  } catch (err) {
    if (err.code === 11000) return false;
    throw err;
  }
}

// Returns true if there was something to delete.
export const unfollow = async (followerId, followeeId) => (await follows().deleteOne({ followerId, followeeId })).deletedCount === 1;

export const countFollowers = (userId) => follows().countDocuments({ followeeId: userId });
export const countFollowing = (userId) => follows().countDocuments({ followerId: userId });
export const isFollowing = async (followerId, followeeId) => (await follows().countDocuments({ followerId, followeeId }, { limit: 1 })) > 0;

// Of these ids, which ones does followerId follow? A Set of id strings, for isFollowing flags in lists.
export async function followedAmong(followerId, ids) {
  const rows = await follows().find({ followerId, followeeId: { $in: ids } }, { projection: { _id: 0, followeeId: 1 } }).toArray();
  return new Set(rows.map((r) => String(r.followeeId)));
}

// Of these ids, which ones follow followeeId? (the "follows you" flags)
export async function followersAmong(followeeId, ids) {
  const rows = await follows().find({ followeeId, followerId: { $in: ids } }, { projection: { _id: 0, followerId: 1 } }).toArray();
  return new Set(rows.map((r) => String(r.followerId)));
}

// ---------- Follower / following lists ----------
// One aggregation (Module 5: Aggregate) for both lists. `side` says which end we start from:
//   'followers': people who follow userId     'following': people userId follows
// $lookup joins each follow to the other person; $facet then splits them into the people the
// viewer may see (newest follow first) and a count of the ones hidden for privacy.
// The { followeeId: 1, createdAt: -1 } and { followerId: 1, createdAt: -1 } indexes serve the $match + $sort.
export function listPipeline(side, userId, viewerId, limit) {
  const [mine, other] = side === 'followers' ? ['followeeId', 'followerId'] : ['followerId', 'followeeId'];
  const visible = { $or: [{ 'user.publicProfile': true }, ...(viewerId ? [{ 'user._id': viewerId }] : [])] };
  return [
    { $match: { [mine]: userId } },
    { $sort: { createdAt: -1 } },
    {
      $lookup: {
        from: 'users', localField: other, foreignField: '_id', as: 'user',
        pipeline: [{ $project: { login: 1, name: 1, avatarUrl: 1, timezone: 1, publicProfile: 1 } }],
      },
    },
    { $unwind: '$user' }, // drops a follow whose user no longer exists
    {
      $facet: {
        users: [{ $match: visible }, { $limit: limit }, { $replaceWith: '$user' }],
        hidden: [{ $match: { $nor: [visible] } }, { $count: 'n' }],
      },
    },
  ];
}

export async function listVisible(side, userId, viewerId, limit) {
  const [r] = await follows().aggregate(listPipeline(side, userId, viewerId, limit)).toArray();
  return { users: r.users, hidden: r.hidden[0]?.n ?? 0 };
}

// ---------- Friend suggestions ----------
// Who follows userId, newest first: the "Follows you" suggestions. Only the ids; the users are loaded once, later.
export async function followerIds(userId, limit) {
  const rows = await follows().find({ followeeId: userId }, { projection: { _id: 0, followerId: 1 } })
    .sort({ createdAt: -1 }).limit(limit).toArray();
  return rows.map((r) => r.followerId);
}

// Friends of friends in one aggregation: every follow made by someone the viewer follows (viaIds),
// grouped by the person followed. n says how many of the viewer's people follow them, via says which.
// The viewer and the people they already follow are dropped in the $match, before the $group.
// The { followerId: 1, followeeId: 1 } index serves the $match.
export function friendsOfFriendsPipeline(viewerId, viaIds, limit) {
  return [
    { $match: { followerId: { $in: viaIds }, followeeId: { $nin: [viewerId, ...viaIds] } } },
    { $group: { _id: '$followeeId', n: { $sum: 1 }, via: { $push: '$followerId' } } },
    { $sort: { n: -1, _id: 1 } },
    { $limit: limit },
  ];
}

export const friendsOfFriends = (viewerId, viaIds, limit) =>
  follows().aggregate(friendsOfFriendsPipeline(viewerId, viaIds, limit)).toArray();

// The most-followed public people, for padding out a short suggestion list. Counting needs a pass
// over the follows, but the $lookup only keeps a public user's _id, and only `limit` rows come back.
export function popularPipeline(excludeIds, limit) {
  return [
    { $match: { followeeId: { $nin: excludeIds } } },
    { $group: { _id: '$followeeId', followers: { $sum: 1 } } },
    {
      $lookup: {
        from: 'users', localField: '_id', foreignField: '_id', as: 'user',
        pipeline: [{ $match: { publicProfile: true } }, { $project: { _id: 1 } }],
      },
    },
    { $match: { 'user.0': { $exists: true } } }, // public and still exists
    { $sort: { followers: -1, _id: 1 } },
    { $limit: limit },
    { $project: { followers: 1 } },
  ];
}

export const popular = (excludeIds, limit) => follows().aggregate(popularPipeline(excludeIds, limit)).toArray();
