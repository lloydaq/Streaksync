// End-to-end API tests against a real (in-memory) MongoDB. Run: npm run test:db
// The first run downloads a MongoDB server binary (about 100 MB), so it takes a minute.
// To use a MongoDB you already have instead, set TEST_MONGODB_URI (it uses a database called streaksync_test).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import request from 'supertest';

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
    expect(board).toHaveLength(2);
    expect(board[0].progressDays).toBeGreaterThanOrEqual(board[1].progressDays);
    for (const row of board) {
      const n = await db.collection('checkins').countDocuments({ habitId: row.habitId, date: { $gte: ch.startDate, $lte: ch.endDate } });
      expect(row.progressDays).toBe(n);
      expect(row.user.login).toMatch(/^demo/);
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

  it('a profile is private until its owner makes it public', async () => {
    await request(app).get('/api/public/users/demo').expect(404);
    await request(app).get('/api/public/users/nobody-here').expect(404);
    const own = await demoAgent.get('/api/public/users/demo').expect(200);
    expect(own.body).toMatchObject({ isOwner: true, publicProfile: false });
    const on = await demoAgent.patch('/api/me').send({ publicProfile: true }).expect(200);
    expect(on.body.publicProfile).toBe(true);
    const pub = await request(app).get('/api/public/users/demo').expect(200);
    expect(pub.body.isOwner).toBe(false);
    expect(Object.keys(pub.body.days[0])).toEqual(['date', 'level']); // no habit names or counts
    expect(pub.body).not.toHaveProperty('timezone');
    await demoAgent.patch('/api/me').send({ publicProfile: false }).expect(200);
    await request(app).get('/api/public/users/demo').expect(404);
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
