// Schema initialization (Module 5). Run with:  npm run db:init            (collections, validators, indexes)
//                                              npm run db:init -- --seed  (also (re)creates the demo data)
// Safe to run more than once. It never touches real users' data; --seed only replaces the demo users.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { MongoClient, ObjectId } from 'mongodb';
import { addDays, todayIn, weekday } from '../../shared/dates.js';

const objectId = { bsonType: 'objectId' };
const day = { bsonType: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' };
const dateOrNull = { bsonType: ['string', 'null'], pattern: '^\\d{4}-\\d{2}-\\d{2}$' };

// $jsonSchema validators: the database itself refuses bad documents, not only the app.
export const validators = {
  users: {
    bsonType: 'object',
    required: ['login', 'timezone', 'tokenVersion', 'createdAt'],
    properties: {
      githubId: { bsonType: 'number' },
      login: { bsonType: 'string', minLength: 1, maxLength: 39 },
      name: { bsonType: ['string', 'null'] },
      avatarUrl: { bsonType: ['string', 'null'] },
      timezone: { bsonType: 'string' },
      tokenVersion: { bsonType: 'number', minimum: 0 },
      isDemo: { bsonType: 'bool' },
      publicProfile: { bsonType: 'bool' },
      lastGithubSyncAt: { bsonType: 'date' },
      githubFollowing: { bsonType: 'array', items: { bsonType: 'number' } }, // GitHub ids they follow, for suggestions
      createdAt: { bsonType: 'date' },
      updatedAt: { bsonType: 'date' },
    },
  },
  habits: {
    bsonType: 'object',
    required: ['userId', 'title', 'type', 'schedule', 'startDate', 'archivedOn', 'order', 'createdAt'],
    properties: {
      userId: objectId,
      title: { bsonType: 'string', minLength: 1, maxLength: 60 },
      description: { bsonType: 'string', maxLength: 200 },
      icon: { bsonType: 'string' },
      color: { bsonType: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
      type: { enum: ['manual', 'github'] },
      schedule: {
        bsonType: 'object',
        required: ['kind'],
        properties: {
          kind: { enum: ['daily', 'weekdays', 'weekly'] },
          days: { bsonType: 'array', items: { bsonType: 'number', minimum: 0, maximum: 6 } },
          timesPerWeek: { bsonType: 'number', minimum: 1, maximum: 6 },
        },
      },
      githubMinContributions: { bsonType: 'number', minimum: 1 },
      startDate: day,
      archivedOn: dateOrNull,
      order: { bsonType: 'number' },
      challengeId: { bsonType: ['objectId', 'null'] },
      createdAt: { bsonType: 'date' },
    },
  },
  checkins: {
    bsonType: 'object',
    required: ['habitId', 'userId', 'date', 'source', 'createdAt'],
    additionalProperties: false,
    properties: {
      _id: objectId,
      habitId: objectId,
      userId: objectId,
      date: day,
      source: { enum: ['manual', 'github'] },
      value: { bsonType: 'number', minimum: 0 },
      createdAt: { bsonType: 'date' },
    },
  },
  github_days: {
    bsonType: 'object',
    required: ['userId', 'date', 'count', 'syncedAt'],
    additionalProperties: false,
    properties: { _id: objectId, userId: objectId, date: day, count: { bsonType: 'number', minimum: 0 }, syncedAt: { bsonType: 'date' } },
  },
  challenges: {
    bsonType: 'object',
    required: ['title', 'ownerId', 'startDate', 'endDate', 'durationDays', 'inviteCode', 'maxParticipants', 'participants', 'createdAt'],
    properties: {
      title: { bsonType: 'string', minLength: 3, maxLength: 60 },
      description: { bsonType: 'string' },
      ownerId: objectId,
      habitTemplate: { bsonType: 'object' },
      startDate: day,
      endDate: day,
      durationDays: { bsonType: 'number', minimum: 7, maximum: 100 },
      inviteCode: { bsonType: 'string', minLength: 6, maxLength: 12 },
      maxParticipants: { bsonType: 'number', minimum: 1 },
      participants: {
        bsonType: 'array',
        items: { bsonType: 'object', required: ['userId', 'habitId', 'joinedAt'], properties: { userId: objectId, habitId: objectId, joinedAt: { bsonType: 'date' } } },
      },
      createdAt: { bsonType: 'date' },
    },
  },
  // One document per "follower follows followee". No extra fields, so it stays a pure link.
  follows: {
    bsonType: 'object',
    required: ['followerId', 'followeeId', 'createdAt'],
    additionalProperties: false,
    properties: { _id: objectId, followerId: objectId, followeeId: objectId, createdAt: { bsonType: 'date' } },
  },
  // "Someone followed you". readAt is null until the person has seen it.
  notifications: {
    bsonType: 'object',
    required: ['userId', 'type', 'actorId', 'createdAt', 'readAt'],
    additionalProperties: false,
    properties: {
      _id: objectId, userId: objectId, actorId: objectId,
      type: { enum: ['follow'] },
      createdAt: { bsonType: 'date' },
      readAt: { bsonType: ['date', 'null'] },
    },
  },
  meta: null,
};

export const indexes = {
  users: [
    { key: { githubId: 1 }, unique: true, partialFilterExpression: { githubId: { $exists: true } } },
    { key: { login: 1 }, unique: true },
    { key: { githubFollowing: 1 } }, // multikey: "who follows this GitHub id?" for friend suggestions
  ],
  habits: [{ key: { userId: 1, archivedOn: 1, order: 1 } }],
  checkins: [
    { key: { habitId: 1, date: 1 }, unique: true }, // one check-in per habit per day: makes the tick idempotent
    { key: { userId: 1, date: 1 } }, // heatmap
  ],
  github_days: [{ key: { userId: 1, date: 1 }, unique: true }],
  challenges: [
    { key: { inviteCode: 1 }, unique: true },
    { key: { 'participants.userId': 1, endDate: -1 } },
  ],
  follows: [
    { key: { followerId: 1, followeeId: 1 }, unique: true }, // one follow per pair: makes PUT idempotent
    { key: { followeeId: 1, createdAt: -1 } }, // someone's followers, newest first (and the count)
    { key: { followerId: 1, createdAt: -1 } }, // who someone follows, newest first (and the count)
  ],
  notifications: [
    { key: { userId: 1, type: 1, actorId: 1 }, unique: true }, // one per follower: re-following never stacks them
    { key: { userId: 1, createdAt: -1 } }, // the list, newest first
    { key: { userId: 1, readAt: 1 } }, // the unread count on the bell
  ],
};

async function ensureCollection(db, name, schema) {
  const validator = schema ? { $jsonSchema: schema } : {};
  const exists = await db.listCollections({ name }).hasNext();
  if (!exists) await db.createCollection(name, { validator });
  else await db.command({ collMod: name, validator });
}

export async function initSchema(db) {
  for (const [name, schema] of Object.entries(validators)) {
    await ensureCollection(db, name, schema);
    if (indexes[name]) await db.collection(name).createIndexes(indexes[name]);
  }
}

// Small seeded random number generator, so the demo data looks the same every time you seed.
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function removeDemoData(db) {
  const demoUsers = await db.collection('users').find({ isDemo: true }, { projection: { _id: 1 } }).toArray();
  const ids = demoUsers.map((u) => u._id);
  if (!ids.length) return 0;
  await db.collection('checkins').deleteMany({ userId: { $in: ids } });
  await db.collection('github_days').deleteMany({ userId: { $in: ids } });
  await db.collection('habits').deleteMany({ userId: { $in: ids } });
  await db.collection('challenges').deleteMany({ ownerId: { $in: ids } });
  await db.collection('challenges').updateMany({}, { $pull: { participants: { userId: { $in: ids } } } });
  await db.collection('follows').deleteMany({ $or: [{ followerId: { $in: ids } }, { followeeId: { $in: ids } }] });
  await db.collection('notifications').deleteMany({ $or: [{ userId: { $in: ids } }, { actorId: { $in: ids } }] });
  await db.collection('users').deleteMany({ _id: { $in: ids } });
  return ids.length;
}

export async function seedDemo(db, { today: todayOverride } = {}) {
  const demo = JSON.parse(await readFile(new URL('./seed/demo.json', import.meta.url), 'utf8'));
  await removeDemoData(db);
  const rand = mulberry32(2026);
  const now = new Date();
  const userIds = {};

  for (const u of demo.users) {
    const _id = new ObjectId();
    userIds[u.login] = _id;
    await db.collection('users').insertOne({
      _id, login: u.login, name: u.name, avatarUrl: null, timezone: u.timezone, tokenVersion: 0, isDemo: true,
      publicProfile: Boolean(u.publicProfile), createdAt: now, updatedAt: now,
    });
  }

  // The demo users follow each other, so the follower lists and the Following card have someone in them.
  const follows = (demo.follows ?? []).map(([from, to]) => ({ followerId: userIds[from], followeeId: userIds[to], createdAt: now }));
  if (follows.length) await db.collection('follows').insertMany(follows);
  // Every seeded follow has its notification: the ones in unreadNotifications are new (two hours ago),
  // the rest were seen three days ago.
  const unread = new Set((demo.unreadNotifications ?? []).map(([from, to]) => `${from}>${to}`));
  const notes = (demo.follows ?? []).map(([from, to]) => {
    const isNew = unread.has(`${from}>${to}`);
    const at = new Date(now.getTime() - (isNew ? 2 : 72) * 3600_000);
    return { userId: userIds[to], type: 'follow', actorId: userIds[from], createdAt: at, readAt: isNew ? null : at };
  });
  if (notes.length) await db.collection('notifications').insertMany(notes);

  const today = todayOverride ?? todayIn(demo.users[0].timezone);
  const start = addDays(today, -(demo.historyDays - 1));
  const habitIds = {};
  const checkins = [];

  for (const [login, habits] of Object.entries(demo.habits)) {
    let order = 0;
    for (const h of habits) {
      const _id = new ObjectId();
      habitIds[`${login}:${h.title}`] = _id;
      const habit = {
        _id, userId: userIds[login], title: h.title, description: h.description, icon: h.icon, color: '#39d353', type: 'manual',
        schedule: h.schedule, startDate: start, archivedOn: null, order: order++, challengeId: null, createdAt: now,
      };
      await db.collection('habits').insertOne(habit);
      // Leave today open (so you can tick it live in the demo); fill the past days.
      for (let d = start; d < today; d = addDays(d, 1)) {
        const scheduled = h.schedule.kind === 'daily' || h.schedule.days.includes(weekday(d));
        if (!scheduled) continue;
        const recent = d >= addDays(today, -h.perfectLastDays);
        if (recent || rand() < h.doneRate) {
          checkins.push({ habitId: _id, userId: userIds[login], date: d, source: 'manual', createdAt: now });
        }
      }
    }
  }

  // Fake GitHub contributions for the demo user, so the GitHub habit works without a real sign-in.
  const ghUser = userIds[demo.github.for];
  const ghHabitId = new ObjectId();
  await db.collection('habits').insertOne({
    _id: ghHabitId, userId: ghUser, title: 'GitHub contributions', description: 'Ticks itself when you make at least 1 contribution',
    icon: 'github', color: '#39d353', type: 'github', schedule: { kind: 'daily', days: [] }, githubMinContributions: 1,
    startDate: addDays(today, -364), archivedOn: null, order: 99, challengeId: null, createdAt: now,
  });
  const ghDays = [];
  for (let d = addDays(today, -364); d <= today; d = addDays(d, 1)) {
    const count = d === today ? 0 : rand() < demo.github.busyRate ? 1 + Math.floor(rand() * demo.github.maxPerDay) : 0;
    ghDays.push({ userId: ghUser, date: d, count, syncedAt: now });
    if (count >= 1) checkins.push({ habitId: ghHabitId, userId: ghUser, date: d, source: 'github', value: count, createdAt: now });
  }
  await db.collection('github_days').insertMany(ghDays);

  // A running challenge owned by demo, so the leaderboard has rows. Each member gets the challenge habit.
  const c = demo.challenge;
  const cStart = addDays(today, -c.startedDaysAgo);
  const challengeId = new ObjectId();
  const members = [];
  for (const m of c.members) {
    const habitId = new ObjectId();
    members.push({ userId: userIds[m.login], habitId, joinedAt: now });
    await db.collection('habits').insertOne({
      _id: habitId, userId: userIds[m.login], title: c.habitTitle, description: `Challenge: ${c.title}`, icon: 'code', color: '#39d353',
      type: 'manual', schedule: { kind: 'daily', days: [] }, startDate: cStart, archivedOn: null, order: 10, challengeId, createdAt: now,
    });
    for (let d = cStart; d < today; d = addDays(d, 1)) {
      if (rand() < m.doneRate) checkins.push({ habitId, userId: userIds[m.login], date: d, source: 'manual', createdAt: now });
    }
  }
  const ownerHabitId = habitIds[`demo:${c.ownerHabit}`];
  await db.collection('habits').updateOne({ _id: ownerHabitId }, { $set: { challengeId } });
  await db.collection('challenges').insertOne({
    _id: challengeId, title: c.title, description: c.description, ownerId: userIds.demo,
    habitTemplate: { title: c.habitTitle, icon: 'code', schedule: { kind: 'daily', days: [] } },
    startDate: cStart, endDate: addDays(cStart, c.durationDays - 1), durationDays: c.durationDays, inviteCode: c.inviteCode, maxParticipants: 50,
    participants: [{ userId: userIds.demo, habitId: ownerHabitId, joinedAt: now }, ...members],
    createdAt: now,
  });

  if (checkins.length) await db.collection('checkins').insertMany(checkins, { ordered: false });
  return { users: demo.users.length, follows: follows.length, checkins: checkins.length, githubDays: ghDays.length, today };
}

// Run directly: node scripts/init-db.js [--seed]
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is missing. Copy server/.env.example to server/.env first.');
    process.exit(1);
  }
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
  try {
    await client.connect();
    const db = client.db(process.env.DB_NAME || 'streaksync');
    await initSchema(db);
    console.log('[init-db] collections, validators and indexes are ready');
    if (process.argv.includes('--seed')) {
      const r = await seedDemo(db);
      console.log(`[init-db] seeded ${r.users} demo users, ${r.follows} follows, ${r.checkins} check-ins, ${r.githubDays} GitHub days (today = ${r.today})`);
      console.log('[init-db] sign in with "Try the demo account" (needs ALLOW_DEMO_LOGIN=true)');
    }
  } catch (err) {
    console.error('[init-db] failed:', err.message);
    if (/querySrv|ENOTFOUND|timed out/i.test(err.message)) console.error('  Check MONGODB_URI and Atlas > Network Access (add your IP).');
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}
