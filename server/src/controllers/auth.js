import { randomBytes } from 'node:crypto';
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import * as gh from '../services/github.js';
import { setSessionCookie, clearSessionCookie } from '../services/session.js';
import { upsertGithubUser, findUserByLogin, bumpTokenVersion, setGithubFollowing } from '../repos/users.js';

const STATE_COOKIE = 'oauth_state';
const stateCookieOpts = { httpOnly: true, sameSite: 'lax', secure: config.isProd, signed: true, path: '/api/auth', maxAge: 10 * 60 * 1000 };

// GET /api/auth/options: tells the login page which buttons to show.
export function options(req, res) {
  res.json({ github: config.github.enabled, demo: config.demoEnabled });
}

// GET /api/auth/github: step 1, send the browser to GitHub with a random state.
export function startGithub(req, res) {
  if (!config.github.enabled) return res.redirect('/login?error=github_not_configured');
  const state = randomBytes(32).toString('hex');
  res.cookie(STATE_COOKIE, state, stateCookieOpts);
  res.redirect(gh.authorizeUrl(state));
}

// GET /api/auth/github/callback?code&state: step 2, GitHub sends the user back here.
export async function githubCallback(req, res) {
  const { code, state, error } = req.query;
  const expected = req.signedCookies?.[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE, { path: '/api/auth' });

  if (error) return res.redirect(`/login?error=${encodeURIComponent(error)}`);
  // CSRF check: the state must match the one we put in the cookie. Otherwise someone forged the callback.
  if (!code || !state || !expected || state !== expected) return res.redirect('/login?error=bad_state');

  try {
    const token = await gh.exchangeCode(String(code));
    const ghUser = await gh.fetchGithubUser(token);
    const user = await upsertGithubUser(ghUser, config.defaultTimezone);

    // Use the token for everything now and throw it away afterwards (it is never stored).
    // Both steps are best-effort: a GitHub hiccup must never stop someone signing in.
    try {
      await gh.ensureGithubHabit(user);
      const days = await gh.fetchContributions(token, 365);
      const n = await gh.applyContributionDays(user, days);
      console.log(`[github] synced ${n} days for ${user.login}`);
    } catch (syncErr) {
      console.warn('[github] contribution sync failed, signing in anyway:', syncErr.message);
    }
    try {
      await setGithubFollowing(user._id, await gh.fetchGithubFollowing(token));
    } catch (followErr) {
      console.warn('[github] could not read who they follow, signing in anyway:', followErr.message);
    }

    setSessionCookie(res, user);
    res.redirect('/');
  } catch (err) {
    console.error('[auth] GitHub sign-in failed:', err.message);
    res.redirect('/login?error=github_failed');
  }
}

// POST /api/auth/demo: only mounted when ALLOW_DEMO_LOGIN=true. Signs in a seeded demo user.
export async function demo(req, res) {
  const login = req.valid.body.who === 'friend' ? 'demo-friend' : 'demo';
  const user = await findUserByLogin(login);
  if (!user) throw new HttpError(404, 'NO_DEMO_USER', 'Run "npm run db:init -- --seed" first to create the demo users');
  setSessionCookie(res, user);
  res.status(204).end();
}

// POST /api/auth/logout: bump tokenVersion so this cookie (and any copy of it) stops working.
export async function logout(req, res) {
  if (req.user) await bumpTokenVersion(req.user._id);
  clearSessionCookie(res);
  res.status(204).end();
}
