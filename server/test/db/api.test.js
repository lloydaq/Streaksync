// End-to-end API tests against a real (in-memory) MongoDB. Run: npm run test:db
// The first run downloads a MongoDB server binary (about 100 MB), so it takes a minute.
// To use a MongoDB you already have instead, set TEST_MONGODB_URI (it uses a database called streaksync_test).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import request from 'supertest';
import { ObjectId } from 'mongodb';

let mongod, db, app, stats, initDb, dates, closeDb, activityLogPath;
let demoAgent, friendAgent;

beforeAll(async () => {
  let uri = process.env.TEST_MONGODB_URI;
  if (!uri) {
    mongod = await MongoMemoryServer.create();
    uri = mongod.getUri();
  }
  process.env.ALLOW_DEMO_LOGIN = 'true';
  process.env.MONGODB_URI = uri;
  // Import after the env is set, because config.js reads it once.
  const dbMod = await import('../../src/db.js');
  db = await dbMod.connect(uri, 'streaksync_test');
  await db.dropDatabase(); // start clean every run
  closeDb = dbMod.close;
  initDb = await import('../../scripts/init-db.js');
  await initDb.initSchema(db);
  await initDb.seedDemo(db);
  stats = await import('../../src/services/stats.js');
  dates = await import('../../../shared/dates.js');
  ({ activityLogPath } = await import('../../src/events/index.js'));
  const { createApp } = await import('../../src/app.js');
  app = await createApp();
  demoAgent = request.agent(app);
  friendAgent = request.agent(app);
});

afterAll(async () => {
  await closeDb?.();
  await mongod?.stop();
});

const gql = (agent, query, variables = {}) => agent.post('/graphql').set('Content-Type', 'application/json').send({ query, variables });

describe('schema initialization', () => {
  it('the database itself rejects a bad check-in', async () => {
    await expect(db.collection('checkins').insertOne({ date: 'tomorrow' })).rejects.toMatchObject({ code: 121 });
  });
  it('running init twice is safe', async () => {
    await initDb.initSchema(db);
    const idx = await db.collection('checkins').indexes();
    expect(idx.some((i) => i.unique && i.key.habitId === 1 && i.key.date === 1)).toBe(true);
  });
});

describe('aggregations', () => {
  it('heatmap pipeline matches countDocuments day by day', async () => {
    const user = await db.collection('users').findOne({ login: 'demo' });
    const today = dates.todayIn(user.timezone);
    const year = Number(today.slice(0, 4));
    const grouped = await db.collection('checkins').aggregate(stats.heatmapPipeline(user._id, year)).toArray();
    expect(grouped.length).toBeGreaterThan(30);
    for (const g of grouped.filter((_, i) => i % 17 === 0)) {
      const n = await db.collection('checkins').countDocuments({ userId: user._id, date: g._id });
      expect(g.completed).toBe(n);
    }
    const hm = await stats.heatmap(user, year);
    expect(hm.days.length).toBe(dates.daysInYear(year));
    expect(hm.daysSoFar).toBe(dates.daysBetween(`${year}-01-01`, today) + 1);
    expect(hm.activeDays).toBeGreaterThan(0);
    expect(hm.activeDays).toBeLessThanOrEqual(hm.daysSoFar);
    expect(hm.days.every((d) => d.level >= 0 && d.level <= 4)).toBe(true);
    expect(hm.days.filter((d) => d.date > today).every((d) => d.level === 0 && d.scheduled === 0)).toBe(true);
  });

  it('leaderboard pipeline returns every participant, best first, with correct counts', async () => {
    const ch = await db.collection('challenges').findOne({ inviteCode: 'LEETCODE' });
    const board = await stats.leaderboard(ch._id);
    expect(board.map((r) => r.user.login).sort()).toEqual(['demo', 'demo-friend', 'meera-reads']);
    expect(board[0].progressDays).toBeGreaterThanOrEqual(board[1].progressDays);
    expect(board[1].progressDays).toBeGreaterThanOrEqual(board[2].progressDays);
    for (const row of board) {
      const n = await db.collection('checkins').countDocuments({ habitId: row.habitId, date: { $gte: ch.startDate, $lte: ch.endDate } });
      expect(row.progressDays).toBe(n);
    }
  });
});

describe('REST API', () => {
  let habitId, ghHabitId, today;

  it('refuses requests without a session', async () => {
    await request(app).get('/api/habits').expect(401);
    const r = await request(app).get('/api/nope').expect(404);
    expect(r.body.error.code).toBe('NOT_FOUND');
  });

  it('demo login sets an httpOnly cookie', async () => {
    const r = await demoAgent.post('/api/auth/demo').send({}).expect(204);
    expect(r.headers['set-cookie'][0]).toMatch(/sid=.*HttpOnly/i);
    const me = await demoAgent.get('/api/me').expect(200);
    expect(me.body.login).toBe('demo');
    expect(me.body).not.toHaveProperty('tokenVersion');
    today = dates.todayIn(me.body.timezone);
  });

  it('lists habits with streaks', async () => {
    const r = await demoAgent.get('/api/habits').expect(200);
    expect(r.body.length).toBeGreaterThanOrEqual(5);
    const water = r.body.find((h) => h.title === 'Drink water');
    expect(water.currentStreak).toBeGreaterThanOrEqual(20);
    ghHabitId = r.body.find((h) => h.type === 'github').id;
  });

  it('validates the body and shows the field', async () => {
    const r = await demoAgent.post('/api/habits').send({ title: '' }).expect(400);
    expect(r.body.error.code).toBe('VALIDATION_FAILED');
    expect(r.body.error.fields.title).toBeTruthy();
    await demoAgent.post('/api/habits').send({ title: { $gt: '' } }).expect(400); // operator injection blocked
  });

  it('creates a habit with 201 and a Location header', async () => {
    const r = await demoAgent.post('/api/habits').send({ title: 'Meditate', icon: 'moon' }).expect(201);
    expect(r.headers.location).toBe(`/api/habits/${r.body.id}`);
    habitId = r.body.id;
  });

  it('PUT check-in is idempotent: 201 then 200', async () => {
    await demoAgent.put(`/api/habits/${habitId}/checkins/${today}`).expect(201);
    await demoAgent.put(`/api/habits/${habitId}/checkins/${today}`).expect(200);
    expect(await db.collection('checkins').countDocuments({ date: today, source: 'manual', userId: { $exists: true } })).toBeGreaterThan(0);
  });

  it('writes the check-in to logs/activity.log through the event', async () => {
    await new Promise((r) => setTimeout(r, 200));
    expect(fs.readFileSync(activityLogPath, 'utf8')).toContain(`ticked "Meditate" for ${today}`);
  });

  it('rejects future days, GitHub habits, bad ids and other people', async () => {
    const r = await demoAgent.put(`/api/habits/${habitId}/checkins/${dates.addDays(today, 1)}`).expect(400);
    expect(r.body.error.code).toBe('BAD_DATE');
    await demoAgent.put(`/api/habits/${habitId}/checkins/2026-13-01`).expect(400);
    await demoAgent.put(`/api/habits/${ghHabitId}/checkins/${today}`).expect(403);
    await demoAgent.put(`/api/habits/not-an-id/checkins/${today}`).expect(404);
    await friendAgent.post('/api/auth/demo').send({ who: 'friend' }).expect(204);
    await friendAgent.put(`/api/habits/${habitId}/checkins/${today}`).expect(404); // not your habit
  });

  it('unticks with DELETE and archives a habit', async () => {
    await demoAgent.delete(`/api/habits/${habitId}/checkins/${today}`).expect(204);
    await demoAgent.delete(`/api/habits/${habitId}/checkins/${today}`).expect(204);
    await demoAgent.delete(`/api/habits/${habitId}`).expect(204);
    const r = await demoAgent.get('/api/habits').expect(200);
    expect(r.body.find((h) => h.id === habitId)).toBeUndefined();
  });

  it('streams a CSV export', async () => {
    const r = await demoAgent.get('/api/export/checkins.csv').expect(200);
    expect(r.headers['content-type']).toMatch(/text\/csv/);
    expect(r.headers['content-disposition']).toMatch(/attachment/);
    expect(r.text.split('\n')[0]).toBe('date,habit,source,value,ticked_at');
    expect(r.text.split('\n').length).toBeGreaterThan(100);
  });

  it('PATCH /api/me checks the time zone', async () => {
    await demoAgent.patch('/api/me').send({ timezone: 'Mars/Olympus' }).expect(400);
    const r = await demoAgent.patch('/api/me').send({ timezone: 'Asia/Kolkata' }).expect(200);
    expect(r.body.timezone).toBe('Asia/Kolkata');
  });
});

describe('habit details, editing, order, weekly goals and profiles', () => {
  let weeklyId;

  it('creates a weekly goal and rejects a bad one', async () => {
    const bad = await demoAgent.post('/api/habits').send({ title: 'Swim', schedule: { kind: 'weekly' } }).expect(400);
    expect(bad.body.error.fields.schedule).toBeTruthy();
    const r = await demoAgent.post('/api/habits').send({ title: 'Swim', schedule: { kind: 'weekly', timesPerWeek: 3, days: [1] } }).expect(201);
    expect(r.body.schedule).toEqual({ kind: 'weekly', days: [], timesPerWeek: 3 });
    weeklyId = r.body.id;
  });

  it('GET /api/habits/:id returns streaks, completion and weekdays', async () => {
    const r = await demoAgent.get(`/api/habits/${weeklyId}`).expect(200);
    expect(r.body).toMatchObject({ streakUnit: 'week', doneThisWeek: 0, totalDone: 0 });
    expect(r.body.weekdays).toHaveLength(7);
    await friendAgent.get(`/api/habits/${weeklyId}`).expect(404); // not yours
  });

  it('PATCH edits a habit, refuses unknown fields and the GitHub habit', async () => {
    const r = await demoAgent.patch(`/api/habits/${weeklyId}`).send({ title: 'Swim 1 km', schedule: { kind: 'daily' } }).expect(200);
    expect(r.body).toMatchObject({ title: 'Swim 1 km', schedule: { kind: 'daily', days: [] }, streakUnit: 'day' });
    await demoAgent.patch(`/api/habits/${weeklyId}`).send({ userId: 'someone' }).expect(400);
    await demoAgent.patch(`/api/habits/${weeklyId}`).send({}).expect(400);
    const gh = (await demoAgent.get('/api/habits').expect(200)).body.find((h) => h.type === 'github');
    await demoAgent.patch(`/api/habits/${gh.id}`).send({ title: 'Hacked' }).expect(403);
  });

  it('PUT /api/habits/order saves the order and needs every habit exactly once', async () => {
    const ids = (await demoAgent.get('/api/habits').expect(200)).body.map((h) => h.id);
    await demoAgent.put('/api/habits/order').send({ ids: ids.slice(1) }).expect(400);
    await demoAgent.put('/api/habits/order').send({ ids: [ids[0], ...ids.slice(0, -1)] }).expect(400);
    const reversed = [...ids].reverse();
    await demoAgent.put('/api/habits/order').send({ ids: reversed }).expect(204);
    expect((await demoAgent.get('/api/habits').expect(200)).body.map((h) => h.id)).toEqual(reversed);
    await demoAgent.delete(`/api/habits/${weeklyId}`).expect(204);
  });

  it('dashboard and heatmap report streak freezes', async () => {
    const me = await demoAgent.get('/api/me').expect(200);
    const year = Number(dates.todayIn(me.body.timezone).slice(0, 4));
    const r = await gql(demoAgent, `query($y: Int!) { dashboard { freezes } heatmap(year: $y) { frozenDays } }`, { y: year });
    expect(r.body.errors).toBeUndefined();
    expect(r.body.data.dashboard.freezes).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(r.body.data.heatmap.frozenDays)).toBe(true);
  });

  it('badges come from the longest streak', async () => {
    const r = await demoAgent.get('/api/me/badges').expect(200);
    expect(r.body.map((b) => b.id)).toEqual(['streak-7', 'streak-30', 'streak-100', 'challenge-finisher']);
    expect(r.body[0].earned).toBe(true);
  });

  it('a private profile is a 404 for others, the same as an unknown login', async () => {
    // The seed makes both demo profiles public (for the follow lists), so start by turning it off.
    const off = await demoAgent.patch('/api/me').send({ publicProfile: false }).expect(200);
    expect(off.body.publicProfile).toBe(false);
    const hidden = await request(app).get('/api/public/users/demo').expect(404);
    const unknown = await request(app).get('/api/public/users/nobody-here').expect(404);
    expect(hidden.body).toEqual(unknown.body);
    const own = await demoAgent.get('/api/public/users/demo').expect(200);
    expect(own.body).toMatchObject({ isOwner: true, publicProfile: false });
    const on = await demoAgent.patch('/api/me').send({ publicProfile: true }).expect(200);
    expect(on.body.publicProfile).toBe(true);
    const pub = await request(app).get('/api/public/users/demo').expect(200);
    expect(pub.body.isOwner).toBe(false);
    expect(Object.keys(pub.body.days[0])).toEqual(['date', 'level']); // no habit names or counts
    expect(pub.body).not.toHaveProperty('timezone');
  });
});

describe('follows', () => {
  const profile = (agent, login) => agent.get(`/api/public/users/${login}`).expect(200).then((r) => r.body);
  // A third, private user that nobody can see, plus helpers to flip someone's profile.
  let secret;
  const setPublic = (login, publicProfile) => db.collection('users').updateOne({ login }, { $set: { publicProfile } });

  beforeAll(async () => {
    const now = new Date();
    const r = await db.collection('users').insertOne({
      login: 'secret-sam', name: 'Sam Secret', timezone: 'UTC', tokenVersion: 0, isDemo: true, publicProfile: false, createdAt: now,
    });
    secret = r.insertedId;
  });

  // The seed also has three more public people for friend suggestions: demo-friend follows priya-codes
  // and arjun-lifts follows demo, so demo has 2 followers and demo-friend follows 2 people.
  it('the seed has both demo users public and following each other', async () => {
    expect(await db.collection('users').countDocuments({ login: { $in: ['demo', 'demo-friend'] }, publicProfile: true })).toBe(2);
    const [demo, friend] = await Promise.all(['demo', 'demo-friend'].map((login) => db.collection('users').findOne({ login })));
    expect(await db.collection('follows').countDocuments({ followerId: { $in: [demo._id, friend._id] }, followeeId: { $in: [demo._id, friend._id] } })).toBe(2);
    expect(await db.collection('follows').countDocuments({})).toBe(4);
    const idx = await db.collection('follows').indexes();
    expect(idx.some((i) => i.unique && i.key.followerId === 1 && i.key.followeeId === 1)).toBe(true);
    await expect(db.collection('follows').insertOne({ followerId: 'x' })).rejects.toMatchObject({ code: 121 });
  });

  it('a profile has follow counts and flags from both sides', async () => {
    const seenByFriend = await profile(friendAgent, 'demo');
    expect(seenByFriend).toMatchObject({ followerCount: 2, followingCount: 1, isFollowing: true, followsYou: true, isOwner: false });
    const anon = await profile(request(app), 'demo');
    expect(anon).toMatchObject({ followerCount: 2, followingCount: 1, isFollowing: false, followsYou: false });
    const own = await profile(demoAgent, 'demo');
    expect(own).toMatchObject({ isOwner: true, isFollowing: false, followsYou: false });

    // demo stops following the friend: the flags flip on each side.
    const r = await demoAgent.delete('/api/me/following/demo-friend').expect(200);
    expect(r.body).toEqual({ following: false, followerCount: 0 });
    expect(await profile(friendAgent, 'demo')).toMatchObject({ isFollowing: true, followsYou: false, followingCount: 0 });
    expect(await profile(demoAgent, 'demo-friend')).toMatchObject({ isFollowing: false, followsYou: true, followerCount: 0 });
  });

  it('following is idempotent, and unfollowing twice is fine too', async () => {
    const a = await demoAgent.put('/api/me/following/demo-friend').expect(200);
    const b = await demoAgent.put('/api/me/following/demo-friend').expect(200);
    expect(a.body).toEqual({ following: true, followerCount: 1 });
    expect(b.body).toEqual(a.body);
    const user = await db.collection('users').findOne({ login: 'demo' });
    expect(await db.collection('follows').countDocuments({ followerId: user._id })).toBe(1);
    // Two at once on a fresh pair: one upserts, the other may lose the race on the unique index; neither is a 500.
    await demoAgent.delete('/api/me/following/demo-friend').expect(200);
    const both = await Promise.all([1, 2].map(() => demoAgent.put('/api/me/following/demo-friend')));
    expect(both.map((x) => x.status)).toEqual([200, 200]);
    expect(await db.collection('follows').countDocuments({ followerId: user._id })).toBe(1);
    await friendAgent.delete('/api/me/following/demo').expect(200);
    await friendAgent.delete('/api/me/following/demo').expect(200);
    await friendAgent.put('/api/me/following/demo').expect(200);
  });

  it('logs follows to the activity log', async () => {
    await new Promise((r) => setTimeout(r, 200));
    expect(fs.readFileSync(activityLogPath, 'utf8')).toContain('demo followed demo-friend');
  });

  it('you cannot follow yourself', async () => {
    const r = await demoAgent.put('/api/me/following/demo').expect(400);
    expect(r.body.error.code).toBe('CANNOT_FOLLOW_SELF');
  });

  it('a private user looks exactly like an unknown login', async () => {
    const priv = await demoAgent.put('/api/me/following/secret-sam').expect(404);
    const unknown = await demoAgent.put('/api/me/following/nobody-here').expect(404);
    expect(priv.body).toEqual(unknown.body);
    expect(priv.body.error.code).toBe('NOT_FOUND');
    // Unfollowing someone private you never followed must not give them away either.
    const privDel = await demoAgent.delete('/api/me/following/secret-sam').expect(404);
    const unknownDel = await demoAgent.delete('/api/me/following/nobody-here').expect(404);
    expect(privDel.body).toEqual(unknownDel.body);
    for (const list of ['followers', 'following']) {
      const a = await demoAgent.get(`/api/public/users/secret-sam/${list}`).expect(404);
      const b = await demoAgent.get(`/api/public/users/nobody-here/${list}`).expect(404);
      expect(a.body).toEqual(b.body);
    }
  });

  it('you can unfollow someone who has gone private since', async () => {
    await setPublic('demo-friend', false);
    const r = await demoAgent.delete('/api/me/following/demo-friend').expect(200);
    expect(r.body).toEqual({ following: false, followerCount: 0 });
    await demoAgent.put('/api/me/following/demo-friend').expect(404); // and cannot follow back while private
    await setPublic('demo-friend', true);
    await demoAgent.put('/api/me/following/demo-friend').expect(200);
  });

  it('follower lists hide private people and say how many', async () => {
    await db.collection('follows').insertOne({ followerId: secret, followeeId: (await db.collection('users').findOne({ login: 'demo' }))._id, createdAt: new Date() });
    const anon = await request(app).get('/api/public/users/demo/followers').expect(200);
    expect(anon.body.hidden).toBe(1);
    expect(anon.body.users.map((u) => u.login)).toEqual(['demo-friend', 'arjun-lifts']); // newest follow first
    expect(anon.body.users[0]).toEqual({
      id: expect.any(String), login: 'demo-friend', name: 'Demo Friend', avatarUrl: null,
      currentStreak: expect.any(Number), isFollowing: false, isYou: false,
    });
    expect((await profile(request(app), 'demo')).followerCount).toBe(3); // counts include everyone

    const mine = await demoAgent.get('/api/public/users/demo/followers').expect(200);
    expect(mine.body.users[0]).toMatchObject({ login: 'demo-friend', isFollowing: true, isYou: false });

    // In the friend's following list, demo sees themself (isYou) even while private.
    await setPublic('demo', false);
    const fr = await demoAgent.get('/api/public/users/demo-friend/following').expect(200);
    expect(fr.body).toMatchObject({ hidden: 0, users: [{ login: 'demo', isYou: true, isFollowing: false }, { login: 'priya-codes', isYou: false }] });
    const frAnon = await request(app).get('/api/public/users/demo-friend/following').expect(200);
    expect(frAnon.body).toMatchObject({ users: [{ login: 'priya-codes' }], hidden: 1 });
    await setPublic('demo', true);
  });

  it('GET /api/me/following lists public people with streaks, best first', async () => {
    const r = await demoAgent.get('/api/me/following').expect(200);
    expect(r.body).toEqual([{
      id: expect.any(String), login: 'demo-friend', name: 'Demo Friend', avatarUrl: null,
      currentStreak: expect.any(Number), longestStreak: expect.any(Number), doneToday: expect.any(Boolean), followsYou: true,
    }]);
    // Follow the private user directly in the database: they still never show up on the card.
    const demo = await db.collection('users').findOne({ login: 'demo' });
    await db.collection('follows').insertOne({ followerId: demo._id, followeeId: secret, createdAt: new Date() });
    expect((await demoAgent.get('/api/me/following').expect(200)).body.map((u) => u.login)).toEqual(['demo-friend']);
    await setPublic('secret-sam', true);
    const both = (await demoAgent.get('/api/me/following').expect(200)).body;
    expect(both.map((u) => u.login)).toEqual(['demo-friend', 'secret-sam']); // streak first: Sam has none
    expect(both[1]).toMatchObject({ currentStreak: 0, followsYou: true });
    await setPublic('secret-sam', false);
  });

  it('search matches login and name prefixes, escapes regex, skips you and private people', async () => {
    const r = await demoAgent.get('/api/users/search?q=DEMO').expect(200);
    expect(r.body).toEqual([{ id: expect.any(String), login: 'demo-friend', name: 'Demo Friend', avatarUrl: null, isFollowing: true }]);
    expect((await demoAgent.get('/api/users/search?q=friend').expect(200)).body.map((u) => u.login)).toEqual(['demo-friend']); // word in name
    expect((await demoAgent.get('/api/users/search?q=riend').expect(200)).body).toEqual([]); // not a prefix
    expect((await demoAgent.get('/api/users/search?q=.*').expect(200)).body).toEqual([]);
    expect((await demoAgent.get('/api/users/search?q=' + encodeURIComponent('(')).expect(200)).body).toEqual([]);
    expect((await demoAgent.get('/api/users/search?q=sam').expect(200)).body).toEqual([]); // private
    await setPublic('secret-sam', true);
    expect((await demoAgent.get('/api/users/search?q=sam').expect(200)).body.map((u) => u.login)).toEqual(['secret-sam']);
    await setPublic('secret-sam', false);
    await demoAgent.get('/api/users/search?q=').expect(400);
    await demoAgent.get('/api/users/search?q=%20%20').expect(400);
    await demoAgent.get(`/api/users/search?q=${'a'.repeat(40)}`).expect(400);
    await demoAgent.get('/api/users/search').expect(400);
  });

  it('the signed-in routes need a session', async () => {
    await request(app).get('/api/me/following').expect(401);
    await request(app).put('/api/me/following/demo').expect(401);
    await request(app).delete('/api/me/following/demo').expect(401);
    await request(app).get('/api/users/search?q=demo').expect(401);
  });

});

describe('suggestions', () => {
  // People made just for these tests, each set up for one reason. All isDemo, so the demo cleanup
  // at the end removes them too; afterAll also takes them out so the later tests see the seed again.
  const ids = {};
  let demo, friend, laterChallengeId, suggestionsFor, mutualText;
  const person = (login, extra = {}) => ({ login, name: null, timezone: 'UTC', tokenVersion: 0, isDemo: true, publicProfile: true, createdAt: new Date(), ...extra });
  const followDoc = (from, to, createdAt = new Date()) => ({ followerId: from, followeeId: to, createdAt });
  const get = (agent = demoAgent) => agent.get('/api/me/suggestions').expect(200).then((r) => r.body);

  beforeAll(async () => {
    ({ suggestionsFor, mutualText } = await import('../../src/services/suggestions.js'));
    [demo, friend] = await Promise.all(['demo', 'demo-friend'].map((login) => db.collection('users').findOne({ login })));
    const people = [
      person('dup'), // follows demo, is followed by demo-friend and shares a challenge: "Follows you" wins
      person('hidden-hal', { publicProfile: false }), // follows demo, but private
      person('pal', { name: 'Pal Person' }), // someone else demo follows (most recently)
      person('fof-two'), // followed by demo-friend and pal
      person('gh-follows-you', { githubId: 9001, githubFollowing: [7001] }),
      person('gh-you-follow', { githubId: 9002 }),
      person('gh-both', { githubId: 9004, githubFollowing: [7001, 1] }),
      person('gh-private', { githubId: 9005, githubFollowing: [7001], publicProfile: false }),
      person('aaron-challenger'), // in the newer challenge, no streak
      person('loner-lou'),
    ];
    const r = await db.collection('users').insertMany(people);
    people.forEach((p, i) => { ids[p.login] = r.insertedIds[i]; });
    // demo signed in with GitHub: id 7001, follows 9002 and 9004 there (and 9005, who is private).
    await db.collection('users').updateOne({ _id: demo._id }, { $set: { githubId: 7001, githubFollowing: [9002, 9004, 9005] } });
    const t = Date.now();
    await db.collection('follows').insertMany([
      followDoc(ids.dup, demo._id),
      followDoc(ids['hidden-hal'], demo._id),
      followDoc(friend._id, ids.dup),
      followDoc(demo._id, ids.pal, new Date(t + 1000)), // newest, so pal is the name in "Followed by ..."
      followDoc(friend._id, ids['fof-two']),
      followDoc(ids.pal, ids['fof-two']),
    ]);
    // A second challenge with a later end date: its title wins for meera, who is in both.
    const meera = await db.collection('users').findOne({ login: 'meera-reads' });
    const later = await db.collection('challenges').insertOne({
      title: 'Later Challenge', ownerId: ids['aaron-challenger'], startDate: '2099-01-01', endDate: '2099-12-31', durationDays: 30,
      inviteCode: 'LATERCH1', maxParticipants: 50, createdAt: new Date(),
      participants: [demo._id, meera._id, ids['aaron-challenger'], ids.dup].map((userId) => ({ userId, habitId: new ObjectId(), joinedAt: new Date() })),
    });
    laterChallengeId = later.insertedId;
  });

  afterAll(async () => {
    const mine = Object.values(ids);
    await db.collection('follows').deleteMany({ $or: [{ followerId: { $in: mine } }, { followeeId: { $in: mine } }] });
    await db.collection('users').deleteMany({ _id: { $in: mine } });
    await db.collection('challenges').deleteOne({ _id: laterChallengeId });
    await db.collection('users').updateOne({ _id: demo._id }, { $unset: { githubId: '', githubFollowing: '' } });
  });

  it('gives each kind of reason, strongest first, then by streak, then by login', async () => {
    const list = await get();
    expect(list.map((s) => [s.login, s.reason.kind, s.reason.text])).toEqual([
      ['arjun-lifts', 'follows-you', 'Follows you'],
      ['dup', 'follows-you', 'Follows you'],
      ['gh-both', 'github', 'You follow them on GitHub'],
      ['gh-follows-you', 'github', 'Follows you on GitHub'],
      ['gh-you-follow', 'github', 'You follow them on GitHub'],
      ['meera-reads', 'challenge', 'In Later Challenge with you'], // has a streak, so before aaron
      ['aaron-challenger', 'challenge', 'In Later Challenge with you'],
      ['fof-two', 'mutual', 'Followed by Pal Person and 1 other'], // 2 shared people beat 1
      ['priya-codes', 'mutual', 'Followed by Demo Friend'],
    ]);
    expect(list[0]).toEqual({
      id: String((await db.collection('users').findOne({ login: 'arjun-lifts' }))._id), login: 'arjun-lifts', name: 'Arjun Mehta',
      avatarUrl: null, currentStreak: expect.any(Number), reason: { kind: 'follows-you', text: 'Follows you' },
    });
    expect(list[0].currentStreak).toBeGreaterThan(0);
    expect(list.find((s) => s.login === 'meera-reads').currentStreak).toBeGreaterThan(0);
    expect(list.find((s) => s.login === 'aaron-challenger').currentStreak).toBe(0);
  });

  it('leaves out you, people you already follow and private people', async () => {
    const logins = (await get()).map((s) => s.login);
    for (const login of ['demo', 'demo-friend', 'pal', 'secret-sam', 'hidden-hal', 'gh-private']) expect(logins).not.toContain(login);
    // Following someone takes them off the list; unfollowing brings them back.
    await demoAgent.put('/api/me/following/gh-both').expect(200);
    expect((await get()).map((s) => s.login)).not.toContain('gh-both');
    await demoAgent.delete('/api/me/following/gh-both').expect(200);
    expect((await get()).map((s) => s.login)).toContain('gh-both');
  });

  it('lists each person once, with their strongest reason', async () => {
    const list = await get();
    expect(list.filter((s) => s.login === 'dup')).toEqual([expect.objectContaining({ reason: { kind: 'follows-you', text: 'Follows you' } })]);
    expect(new Set(list.map((s) => s.id)).size).toBe(list.length);
  });

  it('pads a short list with popular people, only when it is short', async () => {
    expect((await get()).some((s) => s.reason.kind === 'popular')).toBe(false); // demo has 9 personal ones

    const lou = await db.collection('users').findOne({ login: 'loner-lou' });
    await db.collection('follows').insertOne(followDoc(ids.pal, lou._id));
    const list = await suggestionsFor(lou);
    expect(list[0]).toMatchObject({ login: 'pal', reason: { kind: 'follows-you' } });
    const rest = list.slice(1);
    expect(rest.length).toBeGreaterThan(3);
    expect(rest.every((s) => s.reason.kind === 'popular' && s.reason.text === 'Popular on StreakSync')).toBe(true);
    expect(rest.map((s) => s.login)).toContain('demo'); // the most followed
    for (const login of ['loner-lou', 'pal', 'secret-sam', 'arjun-lifts']) expect(rest.map((s) => s.login)).not.toContain(login); // arjun has no followers
    for (const s of rest) expect(await db.collection('follows').countDocuments({ followeeId: new ObjectId(s.id) })).toBeGreaterThan(0);
    const order = rest.map((s) => [-s.currentStreak, s.login]);
    expect(order).toEqual([...order].sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])));
    expect(list.length).toBeLessThanOrEqual(20);
  });

  it('words mutual follows for one, two and more people', () => {
    expect(mutualText('Ann', 1)).toBe('Followed by Ann');
    expect(mutualText('Ann', 2)).toBe('Followed by Ann and 1 other');
    expect(mutualText('Ann', 5)).toBe('Followed by Ann and 4 others');
  });

  it('never sends githubFollowing (or githubId) to the browser', async () => {
    const responses = [
      await demoAgent.get('/api/me').expect(200),
      await demoAgent.get('/api/public/users/demo').expect(200),
      await demoAgent.get('/api/public/users/gh-follows-you').expect(200),
      await demoAgent.get('/api/public/users/demo/followers').expect(200),
      await demoAgent.get('/api/users/search?q=gh').expect(200),
      await demoAgent.get('/api/me/suggestions').expect(200),
    ];
    for (const r of responses) expect(r.text).not.toMatch(/githubFollowing|githubId/);
  });

  it('the database checks githubFollowing and indexes it for the reverse lookup', async () => {
    await expect(db.collection('users').insertOne(person('bad-gh', { githubFollowing: ['octocat'] }))).rejects.toMatchObject({ code: 121 });
    const idx = await db.collection('users').indexes();
    expect(idx.some((i) => i.key.githubFollowing === 1)).toBe(true);
  });

  it('needs a session', async () => {
    await request(app).get('/api/me/suggestions').expect(401);
  });
});

describe('GraphQL API', () => {
  it('about works without signing in; setAboutMessage needs a user', async () => {
    const a = await gql(request(app), '{ about }').expect(200);
    expect(a.body.data.about).toMatch(/StreakSync/);
    const b = await gql(request(app), 'mutation { setAboutMessage(message: "hi") }');
    expect(b.body.errors[0].extensions.code).toBe('UNAUTHENTICATED');
    const c = await gql(demoAgent, 'mutation($m: String!) { setAboutMessage(message: $m) }', { m: 'Built for FSD' });
    expect(c.body.data.setAboutMessage).toBe('Built for FSD');
  });

  it('dashboard and heatmap in one request', async () => {
    const year = Number(dates.todayIn('Asia/Kolkata').slice(0, 4));
    const r = await gql(demoAgent, `query($year: Int!) {
      me { login currentStreak }
      dashboard { today doneToday scheduledToday currentStreak longestStreak }
      heatmap(year: $year) { activeDays daysSoFar days { date level githubCount } }
    }`, { year });
    expect(r.body.errors).toBeUndefined();
    expect(r.body.data.dashboard.scheduledToday).toBeGreaterThan(0);
    expect(r.body.data.dashboard.currentStreak).toBeGreaterThan(10);
    expect(r.body.data.heatmap.days.length).toBeGreaterThan(360);
  });

  it('LocalDate scalar rejects a bad date literal', async () => {
    const r = await gql(demoAgent, 'mutation { challengeAdd(challenge: { title: "Bad", startDate: "2026-13-01", durationDays: 7, habitTitle: "x" }) { id } }');
    expect(r.body.errors[0].message).toMatch(/Dates must look like/);
  });

  const ADD = `mutation($c: ChallengeInput!) { challengeAdd(challenge: $c) { id title inviteCode status daysLeft participantCount myProgress } }`;

  it('challengeAdd returns every field error at once', async () => {
    const r = await gql(demoAgent, ADD, { c: { title: 'x', startDate: '2020-01-01', durationDays: 3, habitTitle: '' } });
    const e = r.body.errors[0];
    expect(e.extensions.code).toBe('BAD_USER_INPUT');
    expect(Object.keys(e.extensions.fields).sort()).toEqual(['durationDays', 'habitTitle', 'startDate', 'title']);
    expect(e.extensions.fields.startDate).toMatch(/past/);
  });

  let code, id;
  it('challengeAdd creates a challenge and its habit', async () => {
    const start = dates.todayIn('Asia/Kolkata');
    const r = await gql(demoAgent, ADD, { c: { title: '21 days of reading', startDate: start, durationDays: 21, habitTitle: 'Read 10 pages', habitIcon: 'book' } });
    expect(r.body.errors).toBeUndefined();
    ({ inviteCode: code, id } = r.body.data.challengeAdd);
    expect(code).toMatch(/^[A-Z2-9]{8}$/);
    expect(r.body.data.challengeAdd.status).toBe('ACTIVE');
    expect(r.body.data.challengeAdd.participantCount).toBe(1);
  });

  it('challengeJoin from a second user, then the leaderboard has both', async () => {
    const bad = await gql(friendAgent, 'mutation { challengeJoin(inviteCode: "NOPE1234") { id } }');
    expect(bad.body.errors[0].extensions.fields.inviteCode).toBeTruthy();
    const r = await gql(friendAgent, 'mutation($c: String!) { challengeJoin(inviteCode: $c) { id participantCount isMember } }', { c: code.toLowerCase() });
    expect(r.body.errors).toBeUndefined();
    expect(r.body.data.challengeJoin.participantCount).toBe(2);
    const again = await gql(friendAgent, 'mutation($c: String!) { challengeJoin(inviteCode: $c) { participantCount } }', { c: code });
    expect(again.body.data.challengeJoin.participantCount).toBe(2); // joining twice is harmless

    const habits = await friendAgent.get('/api/habits').expect(200);
    const h = habits.body.find((x) => x.title === 'Read 10 pages');
    await friendAgent.put(`/api/habits/${h.id}/checkins/${dates.todayIn('Asia/Kolkata')}`).expect(201);

    const lb = await gql(demoAgent, 'query($id: ID!) { challenge(id: $id) { participants { user { login } progressDays doneToday } } }', { id });
    const rows = lb.body.data.challenge.participants;
    expect(rows.map((p) => p.user.login)).toEqual(['demo-friend', 'demo']);
    expect(rows[0]).toMatchObject({ progressDays: 1, doneToday: true });
  });

  it('challengeList filters by status', async () => {
    const r = await gql(demoAgent, '{ challengeList(status: ACTIVE) { title myProgress } }');
    expect(r.body.data.challengeList.map((c) => c.title)).toEqual(expect.arrayContaining(['30 Days LeetCode', '21 days of reading']));
  });

  it('logout makes the old cookie useless', async () => {
    const cookie = (await request(app).post('/api/auth/demo').send({})).headers['set-cookie'];
    await request(app).get('/api/me').set('Cookie', cookie).expect(200);
    await request(app).post('/api/auth/logout').set('Cookie', cookie).expect(204);
    await request(app).get('/api/me').set('Cookie', cookie).expect(401);
  });
});

describe('notifications', () => {
  // A fresh seed, so these tests don't depend on what the earlier ones followed. The seed has
  // demo-friend -> demo (seen three days ago) and arjun-lifts -> demo (new, two hours ago).
  const users = {};
  const notes = () => db.collection('notifications');
  const list = (agent = demoAgent) => agent.get('/api/me/notifications').expect(200).then((r) => r.body);
  const unread = (agent = demoAgent) => agent.get('/api/me/notifications/unread-count').expect(200).then((r) => r.body.unread);

  beforeAll(async () => {
    await initDb.seedDemo(db);
    await demoAgent.post('/api/auth/demo').send({}).expect(204);
    await friendAgent.post('/api/auth/demo').send({ who: 'friend' }).expect(204);
    for (const login of ['demo', 'demo-friend', 'arjun-lifts']) users[login] = await db.collection('users').findOne({ login });
    users.nina = { _id: new ObjectId(), login: 'nina-new', name: 'Nina', timezone: 'UTC', tokenVersion: 0, isDemo: true, publicProfile: true, createdAt: new Date() };
    await db.collection('users').insertOne(users.nina);
  });

  it('the seed gives demo one new and one seen notification, newest first', async () => {
    const body = await list();
    expect(body.unread).toBe(1);
    expect(body.items.map((n) => [n.actor.login, n.read, n.type])).toEqual([['arjun-lifts', false, 'follow'], ['demo-friend', true, 'follow']]);
    // demo follows demo-friend back but not arjun: that is the Follow back button.
    expect(body.items.map((n) => n.isFollowing)).toEqual([false, true]);
    expect(Object.keys(body.items[0]).sort()).toEqual(['actor', 'createdAt', 'id', 'isFollowing', 'read', 'type']);
    expect(Object.keys(body.items[0].actor).sort()).toEqual(['avatarUrl', 'id', 'login', 'name']);
  });

  it('the database enforces the shape and one notification per follower', async () => {
    await expect(notes().insertOne({ userId: users.demo._id, type: 'like', actorId: users.nina._id, createdAt: new Date(), readAt: null })).rejects.toMatchObject({ code: 121 });
    const dup = { userId: users.demo._id, type: 'follow', actorId: users['arjun-lifts']._id, createdAt: new Date(), readAt: null };
    await expect(notes().insertOne(dup)).rejects.toMatchObject({ code: 11000 });
  });

  it('a new follow notifies them, and an unfollow before they look takes it back', async () => {
    await demoAgent.put('/api/me/following/nina-new').expect(200);
    const n = await notes().findOne({ userId: users.nina._id });
    expect(n).toMatchObject({ type: 'follow', actorId: users.demo._id, readAt: null });
    await demoAgent.put('/api/me/following/nina-new').expect(200); // idempotent: still one
    expect(await notes().countDocuments({ userId: users.nina._id })).toBe(1);
    await demoAgent.delete('/api/me/following/nina-new').expect(200);
    expect(await notes().countDocuments({ userId: users.nina._id })).toBe(0);
    await demoAgent.put('/api/me/following/nina-new').expect(200); // a real new follow: notified again
    expect(await notes().countDocuments({ userId: users.nina._id, readAt: null })).toBe(1);
  });

  it('following again after they have seen it is not news: no new notification', async () => {
    expect(await unread(friendAgent)).toBe(0); // demo -> demo-friend was seen in the seed
    await demoAgent.delete('/api/me/following/demo-friend').expect(200);
    await demoAgent.put('/api/me/following/demo-friend').expect(200);
    expect(await unread(friendAgent)).toBe(0);
    expect(await notes().countDocuments({ userId: users['demo-friend']._id })).toBe(1);
  });

  it('a seen notification is hidden while the follow is gone, and back when they follow again', async () => {
    await friendAgent.delete('/api/me/following/demo').expect(200);
    expect((await list()).items.map((n) => n.actor.login)).toEqual(['arjun-lifts']);
    await friendAgent.put('/api/me/following/demo').expect(200);
    const body = await list();
    expect(body.items.map((n) => n.actor.login)).toEqual(['arjun-lifts', 'demo-friend']);
    expect(body.unread).toBe(1);
  });

  it('someone with a private profile is shown without their name', async () => {
    await db.collection('users').updateOne({ _id: users['arjun-lifts']._id }, { $set: { publicProfile: false } });
    const body = await list();
    expect(body.items[0]).toMatchObject({ actor: null, isFollowing: false, read: false });
    expect(JSON.stringify(body)).not.toContain('arjun');
    expect(body.unread).toBe(1);
    await db.collection('users').updateOne({ _id: users['arjun-lifts']._id }, { $set: { publicProfile: true } });
  });

  it('marking read only covers what the list showed', async () => {
    const [newest] = (await list()).items;
    const before = new Date(new Date(newest.createdAt).getTime() - 1).toISOString();
    expect((await demoAgent.post('/api/me/notifications/read').send({ upTo: before }).expect(200)).body).toEqual({ unread: 1 });
    expect((await demoAgent.post('/api/me/notifications/read').send({ upTo: newest.createdAt }).expect(200)).body).toEqual({ unread: 0 });
    expect((await list()).items.every((n) => n.read)).toBe(true);
    // No upTo means "everything until now", and marking again is harmless.
    await demoAgent.post('/api/me/notifications/read').send({}).expect(200);
    expect(await unread()).toBe(0);
  });

  it('checks its input and needs you signed in', async () => {
    const bad = await demoAgent.post('/api/me/notifications/read').send({ upTo: 'yesterday' }).expect(400);
    expect(bad.body.error.code).toBe('VALIDATION_FAILED');
    await demoAgent.post('/api/me/notifications/read').send({ upTo: new Date().toISOString(), all: true }).expect(400);
    await request(app).get('/api/me/notifications').expect(401);
    await request(app).get('/api/me/notifications/unread-count').expect(401);
    await request(app).post('/api/me/notifications/read').send({}).expect(401);
  });
});

// Last, because it deletes the demo users the other tests sign in as.
describe('demo data cleanup', () => {
  it('removing the demo data also removes every follow that touches a demo user', async () => {
    const real = { followerId: new ObjectId(), followeeId: new ObjectId(), createdAt: new Date() };
    await db.collection('follows').insertOne(real);
    expect(await db.collection('follows').countDocuments({})).toBeGreaterThan(1);
    await initDb.removeDemoData(db);
    expect(await db.collection('follows').find({}).toArray()).toEqual([expect.objectContaining({ _id: real._id })]);
  });

  it('and every notification that touches a demo user', async () => {
    await initDb.seedDemo(db);
    expect(await db.collection('notifications').countDocuments({})).toBeGreaterThan(0);
    await initDb.removeDemoData(db);
    expect(await db.collection('notifications').countDocuments({})).toBe(0);
  });
});
