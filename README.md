# StreakSync

A GitHub-style habit tracker with group challenges. You tick habits each day, your year shows up as a green heatmap, your GitHub contributions count as a habit by themselves, and you can race friends in a 30-day challenge with a live leaderboard.

Built for the Full Stack Development course with the MERN stack: MongoDB (native driver), Express 5, React 19 and Node, with both a REST API and a GraphQL API.

![Stack](https://img.shields.io/badge/stack-MongoDB%20·%20Express%20·%20React%20·%20Node-238636)

---

## 1. What you need

| Tool | Version | Get it |
| --- | --- | --- |
| Node.js | 24 LTS (22.12 or newer works) | https://nodejs.org (pick the LTS installer) |
| Git | any | https://git-scm.com |
| A MongoDB Atlas account | free M0 cluster | https://www.mongodb.com/cloud/atlas/register |
| A GitHub account | | only needed for "Sign in with GitHub" |

Check Node after installing:

```bash
node -v    # should print v24.x or v22.12+
npm -v
```

---

## 2. Quick start (about 15 minutes)

All commands run from the project folder (the one with this README).

### macOS / Linux

```bash
npm install
cp server/.env.example server/.env
# now edit server/.env (see sections 3, 4 and 5)
npm run db:init -- --seed
npm run dev
```

### Windows (PowerShell)

```powershell
npm install
Copy-Item server\.env.example server\.env
notepad server\.env
# fill in the values (see sections 3, 4 and 5), save, close
npm run db:init -- --seed
npm run dev
```

Then open **http://localhost:5173** and press **Try the demo account**.

`npm run dev` starts two things at once: the API on port 3000 and the React dev server on port 5173. Always use port **5173** in the browser while developing. Vite passes `/api` and `/graphql` calls through to port 3000, so cookies just work.

Stop both with `Ctrl + C`.

---

## 3. Create the free MongoDB Atlas database

1. Sign in at https://cloud.mongodb.com and create a project (any name, for example `StreakSync`).
2. **Create a cluster**: choose the free **M0** tier, any cloud provider, and the region closest to you (for India, Mumbai `ap-south-1`). Press **Create Deployment**.
3. Atlas asks you to **create a database user**. Pick a username and press **Autogenerate Secure Password**. Copy the password somewhere safe now. Use a password with only letters and numbers, or special characters will need URL-encoding in the connection string.
4. **Network Access** (left menu, under Security): press **Add IP Address** and choose **Add Current IP Address**. If your college Wi-Fi changes IP often, you can add `0.0.0.0/0` (allow from anywhere) for the demo, and remove it after.
5. Press **Connect** on your cluster, then **Drivers**, choose **Node.js**. Copy the connection string. It looks like:

   ```
   mongodb+srv://lloyd:<db_password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0
   ```

6. Put it in `server/.env` as `MONGODB_URI`, replace `<db_password>` with your password, and **add the database name `streaksync` after `.net/`**:

   ```
   MONGODB_URI=mongodb+srv://lloyd:yourPassword@cluster0.abcde.mongodb.net/streaksync?retryWrites=true&w=majority&appName=Cluster0
   ```

7. Run `npm run db:init -- --seed`. It creates the collections with their validators and indexes, and adds two demo users with six months of history. You can run it again at any time: it never deletes your own data, only the demo users.

**No internet or Atlas trouble?** You can also install MongoDB Community Server locally and use `MONGODB_URI=mongodb://127.0.0.1:27017/streaksync`.

---

## 4. Set a JWT secret

The session cookie is signed with `JWT_SECRET`. Make a random one and paste it into `server/.env`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Never commit `server/.env`. It is already in `.gitignore`.

---

## 5. Turn on "Sign in with GitHub" (optional, about 3 minutes)

The demo login works without this. Do it when you want your real contributions in the heatmap.

1. On GitHub open **Settings > Developer settings > OAuth Apps > New OAuth App** (direct link: https://github.com/settings/applications/new).
2. Fill in:
   - **Application name**: `StreakSync (local)`
   - **Homepage URL**: `http://localhost:5173`
   - **Authorization callback URL**: `http://localhost:5173/api/auth/github/callback`
3. Press **Register application**. Copy the **Client ID**.
4. Press **Generate a new client secret** and copy it straight away (GitHub shows it only once).
5. Put both in `server/.env`:

   ```
   GITHUB_CLIENT_ID=Ov23li...
   GITHUB_CLIENT_SECRET=...
   GITHUB_CALLBACK_URL=http://localhost:5173/api/auth/github/callback
   ```

6. Restart `npm run dev`. The terminal now says `GitHub sign-in: on`, and the login page shows **Sign in with GitHub**.

When you sign in, the server asks GitHub for your last 365 days of contributions once, stores the daily counts, and creates a locked habit called **GitHub contributions** that ticks itself. The GitHub access token is used for that one request and then thrown away; it is never stored.

---

## 6. Every command

| Command | What it does |
| --- | --- |
| `npm run dev` | API on :3000 and React on :5173, both reload on save |
| `npm run db:init` | Create collections, JSON-schema validators and indexes (safe to repeat) |
| `npm run db:init -- --seed` | The same, plus fresh demo users and history |
| `npm run try-stats` | Run the heatmap and leaderboard aggregations in the terminal and check them against simple counts |
| `npm test` | Unit tests for the streak maths and CSV export (no database needed) |
| `npm run test:db` | API tests against a throwaway in-memory MongoDB. The first run downloads a MongoDB binary (about 100 MB) once. |
| `npm run build` | Build the React app into `client/dist` |
| `npm start` | Run the API only. If `client/dist` exists it also serves the built app, so after `npm run build` you can open http://localhost:3000 |

If the in-memory MongoDB download is blocked on your network, point the tests at any MongoDB you have: `TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm run test:db` (PowerShell: `$env:TEST_MONGODB_URI="mongodb://127.0.0.1:27017"; npm run test:db`). The tests only touch a database called `streaksync_test`.

---

## 7. Project layout

```
streaksync/
├── client/                 React 19 + Vite + Tailwind 4
│   └── src/
│       ├── main.jsx        StrictMode > ErrorBoundary > Auth > Toast > Router
│       ├── router.jsx      /login, /, /challenges, /challenges/:id, /about
│       ├── context/        AuthContext (who is signed in), ToastContext
│       ├── hooks/          useQuery (GraphQL) and useApi (REST): load on mount
│       ├── lib/            api.js, graphQLFetch.js, icons.js
│       ├── components/     Card, StatCard, ProgressRing, HabitRow, TodayHabitList,
│       │   └── heatmap/    YearHeatmap, HeatmapGrid (event delegation), tooltip, legend
│       ├── layouts/        AppLayout (sidebar), PublicLayout
│       └── pages/          Login, Dashboard, Challenges, ChallengeDetail, About, NotFound
├── server/                 Express 5 + Apollo Server + MongoDB native driver
│   ├── src/
│   │   ├── index.js        start the HTTP server, graceful shutdown
│   │   ├── app.js          middleware order, REST routes, GraphQL, static files, errors
│   │   ├── config.js       reads and checks .env
│   │   ├── db.js           one MongoClient for the whole app
│   │   ├── routes/         URL -> controller
│   │   ├── controllers/    req/res only
│   │   ├── middleware/     requestLogger, requireAuth, validate (zod), errorHandler
│   │   ├── repos/          every MongoDB query lives here
│   │   ├── services/       streaks, stats (aggregations), github, session, challenges
│   │   ├── events/         EventEmitter -> logs/activity.log
│   │   ├── validation/     zod schemas
│   │   └── graphql/        schema.graphql, scalars.js, resolvers/
│   ├── scripts/            init-db.js (validators, indexes, seed), try-stats.js
│   └── test/               unit/ and db/ (vitest + supertest)
├── shared/dates.js         date maths used by both client and server
└── docs/
    ├── hello-world/hello.html   serverless React hello world (open it in a browser)
    └── api.http            every API call, ready to send from VS Code
```

---

## 8. Where each syllabus module lives

| Module | Topic | Where to show it |
| --- | --- | --- |
| 1 | JavaScript: arrays, Set, Map, dates, closures | `shared/dates.js`, `server/src/services/streaks.js` (current and longest streak) |
| 1 | DOM events and event delegation | `client/src/components/heatmap/HeatmapGrid.jsx`: one `mouseover` listener on the `<svg>` for all 365 cells, `event.target.closest('[data-date]')`, tooltip filled with `textContent` |
| 2 | Serverless hello world | `docs/hello-world/hello.html` |
| 2 | React classes | `client/src/components/ErrorBoundary.jsx` |
| 2 | Composing components, props, children | `DashboardPage` is built from `StatCard`, `TodayHabitList`, `YearHeatmap`, `ActiveChallengeCard`; `Card` takes `children` |
| 2 | Dynamic composition | `TodayHabitList` maps habits to `HabitRow`s with keys |
| 3 | State, lifting state up, async state initialization | `DashboardPage` owns the state; `hooks/useQuery.js` loads data in `useEffect`; controlled forms in `AddHabitForm` and `ChallengeFormModal` |
| 4 | Express routing, params, middleware | `server/src/routes/habits.js` (`router.param('id')`), `middleware/` |
| 4 | REST API | `GET/POST/DELETE /api/habits`, `PUT/DELETE /api/habits/:id/checkins/:date`, `GET/PATCH /api/me` |
| 4 | GraphQL schema file, About API, List and Create API | `server/src/graphql/schema.graphql` (read with `fs`), `about`, `setAboutMessage`, `challengeList`, `challengeAdd` |
| 4 | Custom scalars, query variables | `graphql/scalars.js` (`LocalDate`, `DateTime`); every client query uses variables |
| 4 | Input validation and displaying errors | zod in `validation/schemas.js`; REST returns `error.fields`, GraphQL returns `extensions.fields`; forms show each message under its input |
| 5 | Callbacks and events | `server/src/events/index.js`: `bus.emit('checkin:done')` -> callback-style `fs.appendFile` |
| 5 | File system | schema file read, `logs/activity.log` |
| 5 | Buffers and streams | `controllers/export.js`: MongoDB cursor -> `Transform` -> response (CSV download) |
| 5 | MongoDB CRUD, projection, driver | `server/src/repos/*` with the native driver, projections in `repos/users.js` |
| 5 | Aggregation | `services/stats.js`: heatmap pipeline and challenge leaderboard pipeline; check them with `npm run try-stats` |
| 5 | Schema initialization | `server/scripts/init-db.js`: `$jsonSchema` validators, unique indexes, seed data |

---

## 9. Five-minute demo script

1. `npm run dev`, open http://localhost:5173, press **Try the demo account**.
2. Dashboard: greeting by the time of day, today's ring, current and longest streak, active days.
3. Tick **Drink water**. The ring, the streak and today's heatmap square all update. Show `server/logs/activity.log` getting a new line (events and the file system).
4. Hover the heatmap. Open DevTools > Elements to show there is one listener on the `<svg>`, not 365.
5. Press **New habit**, submit it empty: the error appears under the field. Then add a real one.
6. Challenges > **New challenge** with 3 days and no title: all field errors appear at once (GraphQL validation).
7. Open **30 Days LeetCode**: the leaderboard (demo vs demo friend) comes from the aggregation pipeline. Then create a new challenge, copy its invite code, sign out, sign in as **the demo friend**, join with the code typed in lower case, and see both users on the new leaderboard.
8. Download the CSV (streams), then show `docs/hello-world/hello.html` and `npm run try-stats` in the terminal.
9. Optional: sign in with your real GitHub and show the locked **GitHub contributions** habit.

---

## 10. Troubleshooting

| You see | Fix |
| --- | --- |
| `MONGODB_URI is missing` | You have no `server/.env`. Copy it from `server/.env.example`. |
| `querySrv ENOTFOUND` or `Server selection timed out` | Check the connection string, and add your current IP under Atlas > Network Access. Some college networks block port 27017; try a phone hotspot. |
| `bad auth : authentication failed` | Wrong database user or password in the URI. Reset the password in Atlas > Database Access. |
| `JWT_SECRET is missing or shorter than 32 characters` | Make one with the command in section 4. |
| Login page says no demo data | Run `npm run db:init -- --seed`. |
| GitHub says `redirect_uri is not associated with this application` | The callback URL in the GitHub OAuth app and `GITHUB_CALLBACK_URL` must both be exactly `http://localhost:5173/api/auth/github/callback`. |
| `Port 5173 is already in use` | Another `npm run dev` is still running. Close it, or restart the terminal. |
| Windows: `'node' is not recognized` | Reopen the terminal after installing Node, or restart the PC. |

---

## 11. Security notes

- Secrets only live in `server/.env`, which is never committed.
- The session is a signed JWT in an `httpOnly`, `SameSite=Lax` cookie; JavaScript in the page cannot read it. Signing out bumps a version number, so every old cookie stops working.
- GitHub sign-in checks a signed `state` value to stop login CSRF, and the GitHub token is never stored.
- Every input is validated with zod, unknown fields are rejected, and every query is scoped to the signed-in user, so one user cannot read or tick another user's habit.
- MongoDB `$jsonSchema` validators reject bad documents even if the API has a bug.
- The CSV export guards against spreadsheet formula injection.
- The demo login only exists when `ALLOW_DEMO_LOGIN=true`. Turn it off on any deployed copy.

---

## 12. Not in this version (future work)

These were cut to finish by the deadline, and are good "future work" points for the report: friends and an activity feed, badges, habit detail, statistics and settings pages, editing and reordering habits, keyboard shortcuts, storing the GitHub token to refresh contributions later, PKCE, optimistic updates, weekly charts and completion rates, cached streaks, rate limiting, component and end-to-end tests, CI, and deployment.
