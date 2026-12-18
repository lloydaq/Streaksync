import { updateMe, findUserByLogin } from '../repos/users.js';
import { badges, profile } from '../services/stats.js';
import { todayIn } from '../../../shared/dates.js';
import { HttpError } from '../errors.js';

const toPublic = (u) => ({
  id: String(u._id), login: u.login, name: u.name, avatarUrl: u.avatarUrl, timezone: u.timezone,
  isDemo: Boolean(u.isDemo), publicProfile: Boolean(u.publicProfile),
});

// GET /api/me
export function getMe(req, res) {
  res.json(toPublic(req.user));
}

// PATCH /api/me  { timezone?, publicProfile? }   The client sends the browser's time zone after sign-in;
// the Settings page turns the public profile on and off.
export async function patchMe(req, res) {
  const user = await updateMe(req.user._id, req.valid.body);
  res.json(toPublic(user));
}

// GET /api/me/badges
export async function getBadges(req, res) {
  res.json(await badges(req.user));
}

// GET /api/public/users/:login?year=   No sign-in needed, but only for a profile its owner made
// public. The owner can always see their own. A private profile and an unknown login get the
// same 404, so nobody can find out who uses StreakSync.
export async function getPublicProfile(req, res) {
  const { login } = req.valid.params;
  const owner = await findUserByLogin(login);
  const isOwner = owner && req.user && String(req.user._id) === String(owner._id);
  if (!owner || (!owner.publicProfile && !isOwner)) throw new HttpError(404, 'NOT_FOUND', 'This profile is private or does not exist');
  const year = req.valid.query.year ?? Number(todayIn(owner.timezone).slice(0, 4));
  res.json({ ...(await profile(owner, year)), isOwner: Boolean(isOwner) });
}
