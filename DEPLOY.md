# Deploying StreakSync

StreakSync deploys as **one Node web service**: Express serves the API, GraphQL and the built React app from the same address, so cookies stay same-origin and there is no CORS to set up. The database stays on MongoDB Atlas.

This guide uses **Render** (free web service, deploys from GitHub on every push). Railway, Fly.io or any VPS work the same way: build with `npm run build`, start with `npm start`, set the environment variables below.

Time: about 20 minutes the first time.

---

## 0. Before you start

- The code is on GitHub (`origin` → `github.com/lloydaq/Streaksync`). Commit and push everything you want live:
  ```powershell
  git add -A; git commit -m "Ready to deploy"; git push
  ```
- Your local app works with `npm run dev`.
- You have your MongoDB Atlas connection string (the one in `server/.env`).

---

## 1. Let Render reach your Atlas database

Render's free services do not have a fixed IP address, so Atlas has to accept connections from anywhere. Your database password still protects it.

1. Open https://cloud.mongodb.com, then **Security → Network Access**.
2. If `0.0.0.0/0` is not listed: **+ Add IP Address → Allow Access from Anywhere → Confirm**.
3. Wait until it says **Active**.

**Optional, recommended:** use a separate database for the live site so local testing never touches real users. Add `DB_NAME=streaksync_prod` in step 4, then create its collections once from your computer:
```powershell
cd server; $env:DB_NAME="streaksync_prod"; npm run db:init; Remove-Item Env:DB_NAME; cd ..
```
(Without `--seed`: the live site should not have demo users unless you want them.)

---

## 2. Make a fresh secret for production

Never reuse your local `JWT_SECRET`. Generate a new one and keep it for step 4:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

---

## 3. Create the web service on Render

1. Sign up at https://render.com with your GitHub account.
2. **New + → Web Service → Build and deploy from a Git repository**, and pick `Streaksync`. (If it is not listed, click **Configure account** and give Render access to the repo.)
3. Fill in the form:

   | Field | Value |
   | --- | --- |
   | Name | `streaksync` (this becomes `https://streaksync.onrender.com`; if taken, Render adds a suffix, so note the real URL) |
   | Region | the one closest to you, e.g. Singapore |
   | Branch | `main` |
   | Root Directory | *(leave empty)* |
   | Runtime | Node |
   | Build Command | `npm ci --include=dev && npm run build` |
   | Start Command | `npm start` |
   | Instance Type | Free |

   `--include=dev` matters: with `NODE_ENV=production` set, npm would otherwise skip Vite and Tailwind, and the React build would fail.

4. Under **Advanced → Health Check Path**, enter `/api/health` (it pings the database, so Render knows the app is really up).

Do not press Create yet. Add the environment variables first.

---

## 4. Environment variables

In the same form, **Environment Variables → Add Environment Variable**, one per row. Replace `streaksync.onrender.com` with your real Render URL.

| Key | Value |
| --- | --- |
| `NODE_VERSION` | `24` |
| `NODE_ENV` | `production` |
| `MONGODB_URI` | your Atlas string, with `/streaksync` after `.net/` (same as `server/.env`) |
| `JWT_SECRET` | the new value from step 2 |
| `APP_ORIGIN` | `https://streaksync.onrender.com` |
| `GITHUB_CALLBACK_URL` | `https://streaksync.onrender.com/api/auth/github/callback` |
| `GITHUB_CLIENT_ID` | from step 5 (you can add it after the first deploy) |
| `GITHUB_CLIENT_SECRET` | from step 5 |
| `ALLOW_DEMO_LOGIN` | `false` |
| `DB_NAME` | *(optional)* `streaksync_prod` if you did the optional part of step 1 |

Do **not** set `PORT`: Render sets it for you, and the server already reads it.

About `ALLOW_DEMO_LOGIN`: with `true`, anyone can sign in as the demo user and change its data. For a class presentation you can turn it on for the day (and run `db:init -- --seed` against that database); turn it off again afterwards. The server prints a warning while it is on in production.

Now press **Create Web Service**. The first build takes 2-4 minutes. Watch the **Logs** tab; success looks like:
```
[db] connected
[server] API on http://localhost:10000  (GraphQL at /graphql)
[server] GitHub sign-in: on, demo login: off
```

If you have not set the GitHub keys yet, the server refuses to start while demo login is also off ("nobody could sign in"). Either do step 5 first, or set `ALLOW_DEMO_LOGIN=true` for the first deploy.

---

## 5. A GitHub OAuth app for the live site

A GitHub OAuth app allows exactly one callback URL, so the live site needs its own app (keep your local one for development).

1. Open https://github.com/settings/applications/new.
2. Fill in:
   - **Application name:** `StreakSync`
   - **Homepage URL:** `https://streaksync.onrender.com`
   - **Authorization callback URL:** `https://streaksync.onrender.com/api/auth/github/callback`
3. **Register application**, copy the **Client ID**, then **Generate a new client secret** and copy it straight away.
4. In Render: your service → **Environment** → set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` → **Save Changes**. Render redeploys by itself.

---

## 6. Check the live site

1. Open `https://streaksync.onrender.com/api/health`. You should see `{"ok":true,...}`.
2. Open `https://streaksync.onrender.com`, click **Sign in with GitHub**, approve, and you land on Today with your GitHub contributions loaded.
3. Tick a habit, reload the page: it stays ticked.
4. Open the browser's developer tools → Application → Cookies: the `sid` cookie is marked **Secure** and **HttpOnly**.

---

## 7. Updating the site

Every `git push` to `main` redeploys automatically:
```powershell
git add -A; git commit -m "Describe the change"; git push
```
Watch it in Render's **Events** tab. If a deploy fails, the previous version keeps running; Render's **Rollback** button returns to any earlier deploy.

**When a change touches the database rules** (the `$jsonSchema` validators in `server/scripts/init-db.js`, for example weekly goals added the `weekly` schedule), run `db:init` once against the live database after deploying, from your computer with the live connection string. It only updates validators and indexes; it never deletes data:
```powershell
cd server; $env:MONGODB_URI="<live Atlas string>"; npm run db:init; Remove-Item Env:MONGODB_URI; cd ..
```
(Add `$env:DB_NAME="streaksync_prod";` first if you use a separate live database.) Until you do, creating a "times a week" habit fails with a validation error.

---

## Troubleshooting

| What you see | Fix |
| --- | --- |
| Build fails with `vite: not found` | The build command is missing `--include=dev`. |
| Logs: `Server selection timed out` or `querySrv ENOTFOUND` | Atlas Network Access does not allow `0.0.0.0/0` yet (step 1), or `MONGODB_URI` has a typo. |
| Logs: `bad auth` | The password in `MONGODB_URI` is wrong. Symbols like `@ # /` in the password must be URL-encoded (`@` is `%40`). |
| Logs: `JWT_SECRET is missing or shorter than 32 characters` | Paste the value from step 2. |
| Logs: `Neither GitHub sign-in ... nor ALLOW_DEMO_LOGIN=true` | Add the GitHub keys (step 5) or turn demo login on. |
| GitHub: `redirect_uri is not associated with this application` | The callback URL in the GitHub app and `GITHUB_CALLBACK_URL` must match exactly, including `https` and no trailing slash. |
| Signed in, but bounced back to the login page | `NODE_ENV` must be `production` and the site opened over `https`, so the secure cookie is kept. |
| First visit takes about 50 seconds | Free Render services sleep after 15 minutes without traffic and wake on the next visit. A paid instance ($7/month) stays awake. |
| Avatars do not show | The production CSP allows images from `avatars.githubusercontent.com` only; other image hosts need adding in `server/src/app.js`. |
