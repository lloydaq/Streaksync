// Routes that work without signing in.
import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { loginParams, yearQuery } from '../validation/schemas.js';
import { userFromRequest } from '../services/session.js';
import * as me from '../controllers/me.js';
import * as social from '../controllers/social.js';

export const publicRouter = Router();

// Optional sign-in: sets req.user when there is a valid session, and carries on either way.
publicRouter.use(async (req, res, next) => {
  try {
    req.user = await userFromRequest(req);
    next();
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/users/:login', validate({ params: loginParams, query: yearQuery }), me.getPublicProfile);
publicRouter.get('/users/:login/followers', validate({ params: loginParams }), social.followers);
publicRouter.get('/users/:login/following', validate({ params: loginParams }), social.following);
