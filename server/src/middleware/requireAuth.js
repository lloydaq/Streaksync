import { userFromRequest } from '../services/session.js';
import { HttpError } from '../errors.js';

// Put this in front of any route that needs a signed-in user. It sets req.user.
export async function requireAuth(req, res, next) {
  const user = await userFromRequest(req);
  if (!user) return next(new HttpError(401, 'UNAUTHENTICATED', 'Sign in first'));
  req.user = user;
  next();
}
