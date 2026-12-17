// Our own session: a signed JWT in an httpOnly cookie called "sid".
// The browser never sees a GitHub token; JavaScript in the page cannot read this cookie.
import jwt from 'jsonwebtoken';
import { ObjectId } from 'mongodb';
import { config } from '../config.js';
import { findUserById } from '../repos/users.js';

export const SESSION_COOKIE = 'sid';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function cookieOptions() {
  return { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/', maxAge: MAX_AGE_MS };
}

export function setSessionCookie(res, user) {
  const token = jwt.sign({ sub: String(user._id), v: user.tokenVersion ?? 0 }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: '7d',
  });
  res.cookie(SESSION_COOKIE, token, cookieOptions());
}

export function clearSessionCookie(res) {
  const { maxAge, ...opts } = cookieOptions();
  void maxAge;
  res.clearCookie(SESSION_COOKIE, opts);
}

// Returns the signed-in user document, or null. Used by REST (requireAuth) and GraphQL (context).
export async function userFromRequest(req) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    return null; // expired or tampered
  }
  if (!ObjectId.isValid(payload.sub)) return null;
  const user = await findUserById(new ObjectId(payload.sub));
  // tokenVersion goes up on "sign out", which makes every older cookie invalid.
  if (!user || (user.tokenVersion ?? 0) !== payload.v) return null;
  return user;
}
