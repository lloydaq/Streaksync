// Module 4: routing, request matching, route parameters, route lookup, middleware.
import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { habitCreate, habitUpdate, habitOrder, habitIdParams, checkinParams } from '../validation/schemas.js';
import { findOwned } from '../repos/habits.js';
import * as habits from '../controllers/habits.js';
import { HttpError } from '../errors.js';

export const habitsRouter = Router();
habitsRouter.use(requireAuth);

// Runs for every route with :id. A bad id, or a habit that is not yours, is a 404 (never a crash).
habitsRouter.param('id', async (req, res, next, id) => {
  try {
    if (!ObjectId.isValid(id) || String(new ObjectId(id)) !== id) throw new HttpError(404, 'NOT_FOUND', 'Habit not found');
    const habit = await findOwned(new ObjectId(id), req.user._id);
    if (!habit) throw new HttpError(404, 'NOT_FOUND', 'Habit not found');
    req.habit = habit;
    next();
  } catch (err) {
    next(err);
  }
});

habitsRouter.get('/', habits.list);
habitsRouter.post('/', validate({ body: habitCreate }), habits.create);
habitsRouter.put('/order', validate({ body: habitOrder }), habits.reorder);
habitsRouter.get('/:id', validate({ params: habitIdParams }), habits.getOne);
habitsRouter.patch('/:id', validate({ params: habitIdParams, body: habitUpdate }), habits.update);
habitsRouter.delete('/:id', validate({ params: habitIdParams }), habits.archive);
habitsRouter.put('/:id/checkins/:date', validate({ params: checkinParams }), habits.putCheckin);
habitsRouter.delete('/:id/checkins/:date', validate({ params: checkinParams }), habits.deleteCheckin);
