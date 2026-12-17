// Controllers only handle req and res. Queries live in repos/, logic in services/.
import { todayIn } from '../../../shared/dates.js';
import { HttpError } from '../errors.js';
import * as habitsRepo from '../repos/habits.js';
import * as checkinsRepo from '../repos/checkins.js';
import { habitsWithStreaks } from '../services/stats.js';
import { bus } from '../events/index.js';

const toJson = (h) => ({ ...h, id: String(h._id), _id: undefined, userId: undefined });

// GET /api/habits
export async function list(req, res) {
  const habits = await habitsWithStreaks(req.user);
  res.json(habits.map(toJson));
}

// POST /api/habits   -> 201 Created with a Location header
export async function create(req, res) {
  const body = req.valid.body;
  const habit = await habitsRepo.insertHabit({
    userId: req.user._id,
    title: body.title,
    description: body.description,
    icon: body.icon,
    color: body.color,
    type: 'manual',
    schedule: body.schedule,
    startDate: todayIn(req.user.timezone),
    archivedOn: null,
    order: await habitsRepo.nextOrder(req.user._id),
    challengeId: null,
    createdAt: new Date(),
  });
  res.status(201).location(`/api/habits/${habit._id}`).json(toJson(habit));
}

// DELETE /api/habits/:id   Archive, not delete: the history stays in the heatmap.
export async function archive(req, res) {
  const r = await habitsRepo.archive(req.habit._id, req.user._id, todayIn(req.user.timezone));
  if (r.matchedCount === 0) throw new HttpError(404, 'NOT_FOUND', 'Habit not found');
  res.status(204).end();
}

function checkDate(req) {
  const { date } = req.valid.params;
  const habit = req.habit;
  if (habit.type === 'github') throw new HttpError(403, 'AUTO_HABIT', 'This habit ticks itself from GitHub');
  const today = todayIn(req.user.timezone);
  if (date > today || date < habit.startDate) {
    throw new HttpError(400, 'BAD_DATE', 'You can only tick days from the start date to today');
  }
  return date;
}

// PUT /api/habits/:id/checkins/:date   Idempotent: 201 the first time, 200 after that.
export async function putCheckin(req, res) {
  const date = checkDate(req);
  const created = await checkinsRepo.upsertCheckin({ habitId: req.habit._id, userId: req.user._id, date });
  if (created) bus.emit('checkin:done', { user: req.user, habit: req.habit, date });
  res.status(created ? 201 : 200).json({ habitId: String(req.habit._id), date, done: true });
}

// DELETE /api/habits/:id/checkins/:date   204 even if it did not exist.
export async function deleteCheckin(req, res) {
  const date = checkDate(req);
  const r = await checkinsRepo.deleteCheckin(req.habit._id, date);
  if (r.deletedCount) bus.emit('checkin:undone', { user: req.user, habit: req.habit, date });
  res.status(204).end();
}
