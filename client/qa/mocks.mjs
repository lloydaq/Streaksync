// Mock backend for the QA harness: every REST (/api/...) and GraphQL (/graphql) call the client
// makes, answered with realistic demo data so each page renders real content (no Express, no MongoDB).
// Shapes follow server/src/controllers/*.js, server/src/services/stats.js and graphql/schema.graphql.

export const TZ = 'Asia/Kolkata';

const DAY = 86_400_000;
const toMs = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fromMs = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (d, n) => fromMs(toMs(d) + n * DAY);
function todayIn(timeZone) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}`;
}

// Deterministic pseudo-random so screenshots are stable run to run.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export function buildMocks() {
  const today = todayIn(TZ);
  const year = Number(today.slice(0, 4));
  const ME = {
    id: 'u-demo', login: 'demo', name: 'Demo Student', avatarUrl: null, timezone: TZ,
    isDemo: true, publicProfile: true,
  };
  const FRIEND = { id: 'u-friend', login: 'demo-friend', name: 'Demo Friend', avatarUrl: null };
  const RIYA = { id: 'u-riya', login: 'riya', name: 'Riya Sharma', avatarUrl: null };

  const base = { type: 'manual', archivedOn: null, challengeId: null, color: null, createdAt: `${addDays(today, -180)}T04:30:00.000Z` };
  const habits = [
    { ...base, id: 'h1', title: 'LeetCode practice', description: '45 minutes', icon: 'code', schedule: { kind: 'daily', days: [] }, startDate: addDays(today, -180), order: 0, scheduledToday: true, doneToday: true, currentStreak: 14, longestStreak: 31, streakUnit: 'day', freezes: 2 },
    { ...base, id: 'h2', title: 'Workout', description: 'Gym or home workout', icon: 'dumbbell', schedule: { kind: 'weekdays', days: [1, 2, 3, 4, 5] }, startDate: addDays(today, -180), order: 1, scheduledToday: true, doneToday: false, currentStreak: 5, longestStreak: 18, streakUnit: 'day', freezes: 0 },
    { ...base, id: 'h3', title: 'Read 20 pages', description: 'At least 20 pages', icon: 'book', schedule: { kind: 'daily', days: [] }, startDate: addDays(today, -180), order: 2, scheduledToday: true, doneToday: true, currentStreak: 3, longestStreak: 12, streakUnit: 'day', freezes: 0 },
    { ...base, id: 'h4', title: 'Drink water', description: '3 to 4 litres', icon: 'droplet', schedule: { kind: 'daily', days: [] }, startDate: addDays(today, -180), order: 3, scheduledToday: true, doneToday: false, currentStreak: 20, longestStreak: 44, streakUnit: 'day', freezes: 2 },
    { ...base, id: 'h5', title: 'Meditate', description: '10 minutes', icon: 'moon', schedule: { kind: 'weekly', days: [], timesPerWeek: 3 }, startDate: addDays(today, -90), order: 4, scheduledToday: true, doneToday: false, currentStreak: 4, longestStreak: 9, streakUnit: 'week', freezes: 0, doneThisWeek: 1 },
    { ...base, id: 'h6', title: 'GitHub commit', description: 'Ticks itself from GitHub', icon: 'github', type: 'github', schedule: { kind: 'daily', days: [] }, startDate: addDays(today, -180), order: 5, scheduledToday: true, doneToday: true, currentStreak: 9, longestStreak: 27, streakUnit: 'day', freezes: 1 },
  ];
  const due = habits.filter((h) => h.scheduledToday);
  const dashboard = {
    today, doneToday: due.filter((h) => h.doneToday).length, scheduledToday: due.length,
    currentStreak: 23, longestStreak: 41, freezes: 2,
  };

  const badges = [7, 30, 100].map((n) => ({
    id: `streak-${n}`, title: `${n}-day streak`, description: `Tick at least one habit ${n} days in a row.`,
    earned: 41 >= n, progress: Math.min(41, n), goal: n,
  })).concat({ id: 'challenge-finisher', title: 'Challenge finisher', description: 'Do every day of a challenge until it ends.', earned: true, progress: 1, goal: 1 });

  // Heatmap: Jan 1 to today, shades from a seeded random walk; the last 23 days all active.
  function heatmap(y, seed = 7) {
    const r = rng(seed + y);
    const days = [];
    const last = y === year ? today : `${y}-12-31`;
    let activeDays = 0;
    for (let d = `${y}-01-01`; d <= last; d = addDays(d, 1)) {
      const recent = y === year && toMs(today) - toMs(d) < 23 * DAY;
      const x = r();
      const completed = recent ? 2 + Math.floor(x * 4) : x < 0.18 ? 0 : Math.floor(x * 6);
      const scheduled = 5;
      const level = completed === 0 ? 0 : Math.min(4, Math.ceil((completed / scheduled) * 4));
      if (completed) activeDays++;
      days.push({ date: d, completed, scheduled, level, githubCount: r() < 0.6 ? Math.floor(r() * 9) : 0 });
    }
    return { year: y, activeDays, daysSoFar: days.length, days, frozenDays: [addDays(today, -40), addDays(today, -97)].filter((d) => d.startsWith(`${y}-`)) };
  }

  const challenges = [
    {
      id: 'c1', title: '30 days of LeetCode', description: 'One problem a day, any difficulty.', habitTitle: 'LeetCode practice',
      startDate: addDays(today, -17), endDate: addDays(today, 12), durationDays: 30, status: 'ACTIVE', daysLeft: 12,
      participantCount: 3, myProgress: 16, isMember: true, inviteCode: 'LEETCODE', createdAt: `${addDays(today, -20)}T10:00:00.000Z`,
      participants: [
        { progressDays: 17, doneToday: true, user: { ...FRIEND, timezone: TZ, currentStreak: 17, longestStreak: 22, doneToday: true } },
        { progressDays: 16, doneToday: true, user: { ...ME, currentStreak: 23, longestStreak: 41, doneToday: true } },
        { progressDays: 11, doneToday: false, user: { ...RIYA, timezone: TZ, currentStreak: 2, longestStreak: 9, doneToday: false } },
      ],
    },
    {
      id: 'c2', title: 'Hydration sprint', description: 'Three litres, every day.', habitTitle: 'Drink water',
      startDate: addDays(today, -6), endDate: addDays(today, 7), durationDays: 14, status: 'ACTIVE', daysLeft: 7,
      participantCount: 2, myProgress: 6, isMember: true, inviteCode: 'WATER14', createdAt: `${addDays(today, -8)}T10:00:00.000Z`,
      participants: [
        { progressDays: 6, doneToday: false, user: { ...ME, currentStreak: 23, longestStreak: 41, doneToday: true } },
        { progressDays: 5, doneToday: true, user: { ...FRIEND, timezone: TZ, currentStreak: 17, longestStreak: 22, doneToday: true } },
      ],
    },
    {
      id: 'c3', title: 'January reading club', description: '20 pages a day.', habitTitle: 'Read 20 pages',
      startDate: addDays(today, 14), endDate: addDays(today, 44), durationDays: 31, status: 'UPCOMING', daysLeft: 31,
      participantCount: 4, myProgress: 0, isMember: true, inviteCode: 'READ31', createdAt: `${addDays(today, -2)}T10:00:00.000Z`, participants: [],
    },
    {
      id: 'c4', title: 'Autumn 5k prep', description: 'Run or walk 2 km.', habitTitle: 'Morning run',
      startDate: addDays(today, -80), endDate: addDays(today, -60), durationDays: 21, status: 'ENDED', daysLeft: 0,
      participantCount: 5, myProgress: 21, isMember: true, inviteCode: null, createdAt: `${addDays(today, -85)}T10:00:00.000Z`, participants: [],
    },
  ].map((c) => ({ ...c, owner: { ...FRIEND, timezone: TZ, currentStreak: 17, longestStreak: 22, doneToday: true } }));

  let aboutMessage = 'StreakSync: build habits, keep streaks, race friends. (QA mock backend)';

  function profile(login, y) {
    const hm = heatmap(y || year, 11);
    return {
      login, name: login === 'demo' ? ME.name : login, avatarUrl: null, memberSince: `${addDays(today, -180)}T04:30:00.000Z`,
      today, publicProfile: true, currentStreak: 23, longestStreak: 41, year: hm.year, activeDays: hm.activeDays,
      daysSoFar: hm.daysSoFar, days: hm.days.map(({ date, level }) => ({ date, level })), badges, isOwner: login === 'demo',
    };
  }

  // Social graph (follows). demo follows three people; two follow back; one has a private profile.
  const PEOPLE = {
    'demo-friend': { id: 'u-friend', login: 'demo-friend', name: 'Demo Friend', avatarUrl: null, currentStreak: 12, longestStreak: 30, doneToday: true, public: true },
    riya: { id: 'u-riya', login: 'riya', name: 'Riya Sharma', avatarUrl: null, currentStreak: 41, longestStreak: 41, doneToday: false, public: true },
    arjun: { id: 'u-arjun', login: 'arjun', name: 'Arjun Mehta', avatarUrl: null, currentStreak: 7, longestStreak: 19, doneToday: true, public: true },
    karthik: { id: 'u-karthik', login: 'karthik', name: 'Karthik S', avatarUrl: null, currentStreak: 3, longestStreak: 8, doneToday: false, public: true },
    sana: { id: 'u-sana', login: 'sana', name: 'Sana Khan', avatarUrl: null, currentStreak: 15, longestStreak: 22, doneToday: true, public: true },
    'meera-dev': { id: 'u-meera', login: 'meera-dev', name: 'Meera Iyer', avatarUrl: null, currentStreak: 64, longestStreak: 64, doneToday: true, public: true },
    vikram: { id: 'u-vikram', login: 'vikram', name: 'Vikram Rao', avatarUrl: null, currentStreak: 9, longestStreak: 30, doneToday: false, public: true },
    dev: { id: 'u-dev', login: 'dev', name: 'Dev Patel', avatarUrl: null, currentStreak: 120, longestStreak: 120, doneToday: true, public: true },
    hidden: { id: 'u-hidden', login: 'hidden', name: 'Private Person', avatarUrl: null, currentStreak: 2, longestStreak: 2, doneToday: false, public: false },
  };
  const iFollow = new Set(['demo-friend', 'riya', 'arjun']);
  const followsMe = new Set(['demo-friend', 'arjun', 'hidden']);
  // Notifications, newest first: Sana followed a few minutes ago (new), the others were seen before.
  const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
  const notifications = [
    { id: 'n-sana', login: 'sana', createdAt: ago(6), read: false },
    { id: 'n-friend', login: 'demo-friend', createdAt: ago(2 * 1440), read: true },
    { id: 'n-hidden', login: 'hidden', createdAt: ago(9 * 1440), read: true },
  ];
  const notificationBody = () => ({
    unread: notifications.filter((n) => !n.read).length,
    items: notifications.map((n) => {
      const u = PEOPLE[n.login];
      return {
        id: n.id, type: 'follow', createdAt: n.createdAt, read: n.read,
        actor: u.public ? card(u) : null, isFollowing: u.public && iFollow.has(n.login),
      };
    }),
  });
  // For QA: someone follows demo right now.
  function pushFollow(login) {
    notifications.unshift({ id: `n-${login}-${Date.now()}`, login, createdAt: new Date().toISOString(), read: false });
  }
  const card = (u, extra = {}) => ({ id: u.id, login: u.login, name: u.name, avatarUrl: u.avatarUrl, ...extra });
  const followersOf = (login) => login === 'demo' ? [...followsMe] : login === 'demo-friend' ? ['demo', 'riya'] : ['demo-friend'];
  const followingOf = (login) => login === 'demo' ? [...iFollow] : login === 'demo-friend' ? ['demo'] : [];
  function socialFor(login) {
    if (login === 'demo') return { followerCount: followsMe.size, followingCount: iFollow.size, isFollowing: false, followsYou: false };
    return { followerCount: followersOf(login).length + (iFollow.has(login) ? 1 : 0), followingCount: followingOf(login).length, isFollowing: iFollow.has(login), followsYou: followsMe.has(login) };
  }
  function listOf(logins) {
    const users = [];
    let hidden = 0;
    for (const l of logins) {
      if (l === 'demo') { users.push(card({ ...ME, id: ME.id }, { currentStreak: 23, isFollowing: false, isYou: true })); continue; }
      const u = PEOPLE[l];
      if (!u?.public) { hidden += 1; continue; }
      users.push(card(u, { currentStreak: u.currentStreak, isFollowing: iFollow.has(l), isYou: false }));
    }
    return { users, hidden };
  }

  // REST: returns { status, body } or null when unknown.
  function rest(method, pathname, search, body) {
    const p = pathname;
    if (p === '/api/me' && method === 'GET') return { status: 200, body: ME };
    if (p === '/api/me' && method === 'PATCH') { Object.assign(ME, body ?? {}); return { status: 200, body: ME }; }
    if (p === '/api/me/badges') return { status: 200, body: badges };
    if (p === '/api/auth/options') return { status: 200, body: { github: false, demo: true } };
    if (p === '/api/auth/demo' || p === '/api/auth/logout') return { status: 204 };
    if (p === '/api/habits' && method === 'GET') return { status: 200, body: habits };
    if (p === '/api/habits/order') return { status: 204 };
    let m = p.match(/^\/api\/habits\/([^/]+)\/checkins\/([\d-]+)$/);
    if (m) {
      const h = habits.find((x) => x.id === m[1]);
      if (h) h.doneToday = method === 'PUT';
      dashboard.doneToday = due.filter((x) => x.doneToday).length;
      return method === 'PUT' ? { status: 200, body: { habitId: m[1], date: m[2], done: true } } : { status: 204 };
    }
    m = p.match(/^\/api\/habits\/([^/]+)$/);
    if (m) {
      const h = habits.find((x) => x.id === m[1]);
      if (!h) return { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Habit not found' } } };
      if (method === 'DELETE') return { status: 204 };
      const weekdays = Array.from({ length: 7 }, (_, day) => ({ day, scheduled: 25, done: 18 + (day % 5) }));
      return { status: 200, body: { ...h, totalDone: 142, completionRate: 0.82, weekdays } };
    }
    if (p === '/api/me/following' && method === 'GET') {
      const list = [...iFollow].map((l) => PEOPLE[l]).filter((u) => u.public)
        .map((u) => card(u, { currentStreak: u.currentStreak, longestStreak: u.longestStreak, doneToday: u.doneToday, followsYou: followsMe.has(u.login) }))
        .sort((a, b) => b.currentStreak - a.currentStreak || a.login.localeCompare(b.login));
      return { status: 200, body: list };
    }
    m = p.match(/^\/api\/me\/following\/([^/]+)$/);
    if (m) {
      const l = decodeURIComponent(m[1]);
      if (l === 'demo') return { status: 400, body: { error: { code: 'CANNOT_FOLLOW_SELF', message: 'You cannot follow yourself' } } };
      if (!PEOPLE[l]?.public && method === 'PUT') return { status: 404, body: { error: { code: 'NOT_FOUND', message: 'This profile is private or does not exist' } } };
      if (method === 'PUT') iFollow.add(l); else iFollow.delete(l);
      return { status: 200, body: { following: method === 'PUT', followerCount: socialFor(l).followerCount } };
    }
    if (p === '/api/me/notifications') return { status: 200, body: notificationBody() };
    if (p === '/api/me/notifications/unread-count') return { status: 200, body: { unread: notificationBody().unread } };
    if (p === '/api/me/notifications/read' && method === 'POST') {
      const upTo = body?.upTo ? new Date(body.upTo) : new Date();
      for (const n of notifications) if (new Date(n.createdAt) <= upTo) n.read = true;
      return { status: 200, body: { unread: notificationBody().unread } };
    }
    if (p === '/api/me/suggestions') {
      const reasons = {
        karthik: { kind: 'challenge', text: 'In 30 days of LeetCode with you' },
        sana: { kind: 'follows-you', text: 'Follows you' },
        'meera-dev': { kind: 'github', text: 'You follow them on GitHub' },
        vikram: { kind: 'mutual', text: 'Followed by Riya Sharma and 1 other' },
        dev: { kind: 'popular', text: 'Popular on StreakSync' },
      };
      const order = ['sana', 'meera-dev', 'karthik', 'vikram', 'dev'];
      const list = order.filter((l) => PEOPLE[l]?.public && !iFollow.has(l))
        .map((l) => card(PEOPLE[l], { currentStreak: PEOPLE[l].currentStreak, reason: reasons[l] }));
      return { status: 200, body: list };
    }
    if (p === '/api/users/search') {
      const q = (new URLSearchParams(search).get('q') ?? '').toLowerCase();
      const hits = Object.values(PEOPLE).filter((u) => u.public && (u.login.startsWith(q) || u.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q))));
      return { status: 200, body: hits.map((u) => card(u, { isFollowing: iFollow.has(u.login) })) };
    }
    m = p.match(/^\/api\/public\/users\/([^/]+)\/(followers|following)$/);
    if (m) {
      const l = decodeURIComponent(m[1]);
      return { status: 200, body: listOf(m[2] === 'followers' ? (l === 'demo' ? [...followsMe] : followersOf(l).concat(iFollow.has(l) ? ['demo'] : [])) : followingOf(l)) };
    }
    m = p.match(/^\/api\/public\/users\/([^/]+)$/);
    if (m) {
      const l = decodeURIComponent(m[1]);
      return { status: 200, body: { ...profile(l, Number(new URLSearchParams(search).get('year')) || null), ...socialFor(l), name: PEOPLE[l]?.name ?? (l === 'demo' ? ME.name : l) } };
    }
    return null;
  }

  // GraphQL: build `data` from the top-level fields the query asks for. Extra fields are harmless.
  function graphql(query, variables = {}) {
    const data = {};
    if (/setAboutMessage/.test(query)) { aboutMessage = variables.message; data.setAboutMessage = aboutMessage; return { data }; }
    if (/challengeJoin/.test(query)) return { data: { challengeJoin: { id: 'c1' } } };
    if (/challengeAdd/.test(query)) return { data: { challengeAdd: { ...challenges[0], id: 'c-new' } } };
    if (/\babout\b/.test(query)) data.about = aboutMessage;
    if (/\bdashboard\b/.test(query)) data.dashboard = dashboard;
    if (/\bheatmap\s*\(/.test(query)) data.heatmap = heatmap(variables.year ?? year, variables.habitId ? 3 : 7);
    if (/\bchallengeList\b/.test(query)) {
      const st = query.match(/challengeList\s*\(\s*status:\s*(\w+)/)?.[1];
      data.challengeList = st ? challenges.filter((c) => c.status === st) : challenges;
    }
    if (/\bchallenge\s*\(/.test(query)) data.challenge = challenges.find((c) => c.id === variables.id) ?? null;
    if (/\bme\s*\{/.test(query)) data.me = { ...ME, currentStreak: 23, longestStreak: 41, doneToday: true };
    return { data };
  }

  return { rest, graphql, today, ME, pushFollow, notifications };
}
