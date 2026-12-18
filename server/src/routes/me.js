import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { mePatch } from '../validation/schemas.js';
import * as me from '../controllers/me.js';

export const meRouter = Router();
meRouter.use(requireAuth);
meRouter.get('/', me.getMe);
meRouter.patch('/', validate({ body: mePatch }), me.patchMe);
meRouter.get('/badges', me.getBadges);
