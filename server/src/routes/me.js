import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { mePatch, loginParams } from '../validation/schemas.js';
import * as me from '../controllers/me.js';
import * as social from '../controllers/social.js';

export const meRouter = Router();
meRouter.use(requireAuth);
meRouter.get('/', me.getMe);
meRouter.patch('/', validate({ body: mePatch }), me.patchMe);
meRouter.get('/badges', me.getBadges);
meRouter.get('/following', social.myFollowing);
meRouter.get('/suggestions', social.suggestions);
meRouter.put('/following/:login', validate({ params: loginParams }), social.follow);
meRouter.delete('/following/:login', validate({ params: loginParams }), social.unfollow);
