/** Payload validation for resolvers (zod). Failures become VALIDATION errors with readable messages. */
import { z } from 'zod';
import { isIsoDate } from '../../packages/engine/src';
import { AppError } from './errors';

export const isoDate = z.string().refine(isIsoDate, 'must be a date like 2026-12-20');
export const hours = z.number().finite().nonnegative().max(100000);
export const id = z.string().min(1).max(64);
export const componentKind = z.enum(['airframe', 'engine', 'propeller', 'appliance']);

export function parse<T>(schema: z.ZodType<T>, payload: unknown): T {
  const r = schema.safeParse(payload ?? {});
  if (r.success) return r.data;
  throw new AppError('VALIDATION', r.error.issues.map((i) => `${i.path.join('.') || 'payload'} ${i.message}`).join('; '));
}
