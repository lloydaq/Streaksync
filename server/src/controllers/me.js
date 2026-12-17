import { setTimezone } from '../repos/users.js';

const toPublic = (u) => ({
  id: String(u._id), login: u.login, name: u.name, avatarUrl: u.avatarUrl, timezone: u.timezone, isDemo: Boolean(u.isDemo),
});

// GET /api/me
export function getMe(req, res) {
  res.json(toPublic(req.user));
}

// PATCH /api/me  { timezone }   The client sends the browser's time zone after sign-in.
export async function patchMe(req, res) {
  const user = await setTimezone(req.user._id, req.valid.body.timezone);
  res.json(toPublic(user));
}
