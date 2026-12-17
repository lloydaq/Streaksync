import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { checkinsCsv } from '../controllers/export.js';

export const exportRouter = Router();
exportRouter.get('/checkins.csv', requireAuth, checkinsCsv);
