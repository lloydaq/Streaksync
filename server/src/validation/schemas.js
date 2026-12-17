// zod schemas shared by REST (validate middleware) and GraphQL (challengeAdd).
import { z } from 'zod';
import { isLocalDate, isValidTimeZone } from '../../../shared/dates.js';

export const ICONS = ['target', 'code', 'book', 'dumbbell', 'droplet', 'moon', 'briefcase', 'music', 'pen', 'run', 'flame', 'github'];

export const localDate = z.string().refine(isLocalDate, { message: 'Use a real date like 2026-12-17' });

export const habitCreate = z.strictObject({
  title: z.string().trim().min(1, 'Title is required').max(60, 'Keep the title under 60 characters'),
  description: z.string().trim().max(120, 'Keep it under 120 characters').optional().default(''),
  icon: z.enum(ICONS).optional().default('target'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Colour must look like #39d353').optional().default('#39d353'),
  schedule: z
    .strictObject({
      kind: z.enum(['daily', 'weekdays']),
      days: z.array(z.number().int().min(0).max(6)).max(7).optional().default([]),
    })
    .optional()
    .default({ kind: 'daily', days: [] })
    .refine((s) => s.kind === 'daily' || s.days.length > 0, { message: 'Pick at least one day' }),
});

export const habitIdParams = z.object({ id: z.string() });
export const checkinParams = z.object({ id: z.string(), date: localDate });

export const mePatch = z.strictObject({
  timezone: z.string().refine(isValidTimeZone, { message: 'Unknown time zone' }),
});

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
