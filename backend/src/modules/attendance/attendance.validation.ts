import { z } from 'zod';
import { ALL_ATTENDANCE_STATUSES } from '../../constants/attendance';
import { dateOnlySchema, objectIdSchema } from '../../utils/validators';

export const markParamsSchema = z.object({
  employeeId: objectIdSchema,
  date: dateOnlySchema,
});

export const markBodySchema = z.object({
  status: z.enum(ALL_ATTENDANCE_STATUSES as [string, ...string[]]),
});

export const monthlyParamsSchema = z.object({ employeeId: objectIdSchema });

export const monthlyQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
});

export const dayQuerySchema = z.object({
  date: dateOnlySchema.optional(),
});
