import { z } from 'zod';
import mongoose from 'mongoose';

/** Zod schema for a Mongo ObjectId string — rejects malformed ids before any DB call. */
export const objectIdSchema = z
  .string()
  .refine((v) => mongoose.Types.ObjectId.isValid(v), { message: 'Invalid id.' });

/** 'YYYY-MM-DD' date-only string. */
export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected date in YYYY-MM-DD format.');

/** Common paginated-list query params. */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type Pagination = z.infer<typeof paginationQuerySchema>;
