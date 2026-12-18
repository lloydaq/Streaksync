// zod schemas shared by REST (validate middleware) and GraphQL (challengeAdd).
import { z } from 'zod';
import { isLocalDate, isValidTimeZone } from '../../../shared/dates.js';

export const ICONS = ['target', 'code', 'book', 'dumbbell', 'droplet', 'moon', 'briefcase', 'music', 'pen', 'run', 'flame', 'github'];

export const localDate = z.string().refine(isLocalDate, { message: 'Use a real date like 2026-12-17' });

// daily, some weekdays (days: 0 = Sunday ... 6 = Saturday), or a weekly goal ("3 times a week").
// The output always has the same shape, so a weekly habit never carries stale days and back.
const schedule = z
  .strictObject({
    kind: z.enum(['daily', 'weekdays', 'weekly']),
    days: z.array(z.number().int().min(0).max(6)).max(7).optional().default([]),
    timesPerWeek: z.number().int('Whole times only').min(1, 'At least once a week').max(6, 'For 7 times a week, pick Every day').optional(),
  })
  .refine((s) => s.kind !== 'weekdays' || s.days.length > 0, { message: 'Pick at least one day' })
  .refine((s) => s.kind !== 'weekly' || s.timesPerWeek !== undefined, { message: 'Say how many times a week' })
  .transform((s) => {
    if (s.kind === 'weekly') return { kind: 'weekly', days: [], timesPerWeek: s.timesPerWeek };
    return { kind: s.kind, days: s.kind === 'daily' ? [] : [...new Set(s.days)].sort() };
  });

const habitFields = {
  title: z.string().trim().min(1, 'Title is required').max(60, 'Keep the title under 60 characters'),
  description: z.string().trim().max(120, 'Keep it under 120 characters'),
  icon: z.enum(ICONS.filter((i) => i !== 'github')),
  schedule,
};

export const habitCreate = z.strictObject({
  title: habitFields.title,
  description: habitFields.description.optional().default(''),
  icon: habitFields.icon.optional().default('target'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Colour must look like #39d353').optional().default('#39d353'),
  schedule: schedule.optional().default({ kind: 'daily', days: [] }),
});

// PATCH: any of the editable fields, at least one.
export const habitUpdate = z
  .strictObject({
    title: habitFields.title.optional(),
    description: habitFields.description.optional(),
    icon: habitFields.icon.optional(),
    schedule: schedule.optional(),
  })
  .refine((o) => Object.keys(o).length > 0, { message: 'Nothing to change' });

// PUT /api/habits/order: every active habit id, in the new order.
export const habitOrder = z.strictObject({
  ids: z.array(z.string().regex(/^[0-9a-f]{24}$/, 'Not a habit id')).min(1).max(200),
});

export const habitIdParams = z.object({ id: z.string() });
export const checkinParams = z.object({ id: z.string(), date: localDate });

export const mePatch = z
  .strictObject({
    timezone: z.string().refine(isValidTimeZone, { message: 'Unknown time zone' }).optional(),
    publicProfile: z.boolean().optional(),
  })
  .refine((o) => Object.keys(o).length > 0, { message: 'Nothing to change' });

export const loginParams = z.object({ login: z.string().regex(/^[A-Za-z0-9-]{1,39}$/, 'Not a GitHub login') });
// GET /api/users/search?q=   A GitHub login is at most 39 characters, so a longer q can never match one.
export const userSearchQuery = z.object({
  q: z.string('Type something to search for').trim().min(1, 'Type something to search for').max(39, 'Keep it under 40 characters'),
});
// POST /api/me/notifications/read   Mark seen up to this time (the newest notification the list showed).
export const notificationsRead = z.strictObject({ upTo: z.iso.datetime({ offset: true }).transform((t) => new Date(t)).optional() });
export const yearQuery = z.object({ year: z.coerce.number().int().min(2000).max(2100).optional() });

export const demoLogin = z.strictObject({ who: z.enum(['demo', 'friend']).optional().default('demo') });

// Challenge rules (the dates are checked in the resolver, because they depend on "today").
export const challengeInput = z.strictObject({
  title: z.string().trim().min(3, 'Title needs at least 3 characters').max(60, 'Keep the title under 60 characters'),
  description: z.string().trim().max(200, 'Keep it under 200 characters').nullish(),
  startDate: localDate,
  durationDays: z.number().int('Whole days only').min(7, 'At least 7 days').max(100, 'At most 100 days'),
  habitTitle: z.string().trim().min(1, 'Name the daily habit').max(60, 'Keep it under 60 characters'),
  habitIcon: z.enum(ICONS).nullish(),
});
