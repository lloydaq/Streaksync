// Finding other people to follow. Signed-in only: search is how you discover users,
// so it is not open to anonymous scraping.
import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { userSearchQuery } from '../validation/schemas.js';
import * as social from '../controllers/social.js';

export const usersRouter = Router();
usersRouter.use(requireAuth);
usersRouter.get('/search', validate({ query: userSearchQuery }), social.search);
