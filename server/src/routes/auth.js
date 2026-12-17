// Routes only map URLs to controller functions.
import { Router } from 'express';
import { config } from '../config.js';
import * as auth from '../controllers/auth.js';
import { validate } from '../middleware/validate.js';
import { demoLogin } from '../validation/schemas.js';
import { userFromRequest } from '../services/session.js';

export const authRouter = Router();

authRouter.get('/options', auth.options);
authRouter.get('/github', auth.startGithub);
authRouter.get('/github/callback', auth.githubCallback);

// The demo route only exists when ALLOW_DEMO_LOGIN=true. Otherwise it is a 404.
if (config.demoEnabled) {
  authRouter.post('/demo', validate({ body: demoLogin }), auth.demo);
}

authRouter.post('/logout', async (req, res, next) => {
  req.user = await userFromRequest(req);
  next();
}, auth.logout);
