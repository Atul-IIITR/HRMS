import { z } from 'zod';
import { ALL_ROLES } from '../../constants/roles';
import { dateOnlySchema, objectIdSchema, paginationQuerySchema } from '../../utils/validators';

const nameField = z.string().trim().min(1).max(60);

/** Admin: create a new employee. */
export const createEmployeeSchema = z.object({
  employeeCode: z.string().trim().min(2).max(20),
  firstName: nameField,
  lastName: nameField,
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(72),
  role: z.enum(ALL_ROLES as [string, ...string[]]),
  department: z.string().trim().min(1).max(60),
  designation: z.string().trim().min(1).max(60),
  joiningDate: dateOnlySchema,
  managerId: objectIdSchema.nullable().optional(),
});

/**
 * Admin: full editable representation for PUT /employees/:id.
 * Manager assignment and active status are deliberately excluded — they have
 * dedicated PUT endpoints (documented update semantics).
 */
export const adminUpdateEmployeeSchema = z.object({
  firstName: nameField,
  lastName: nameField,
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(ALL_ROLES as [string, ...string[]]),
  department: z.string().trim().min(1).max(60),
  designation: z.string().trim().min(1).max(60),
  joiningDate: dateOnlySchema,
});

/** Self-service: an employee may only edit these personal fields on their own profile. */
export const profileUpdateSchema = z.object({
  firstName: nameField,
  lastName: nameField,
});

export const assignManagerSchema = z.object({
  managerId: objectIdSchema.nullable(),
});

export const setStatusSchema = z.object({
  isActive: z.boolean(),
});

export const employeeIdParamSchema = z.object({ id: objectIdSchema });

export const listEmployeesQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(80).optional(),
  department: z.string().trim().max(60).optional(),
  role: z.enum(ALL_ROLES as [string, ...string[]]).optional(),
  managerId: objectIdSchema.optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type AdminUpdateEmployeeInput = z.infer<typeof adminUpdateEmployeeSchema>;
export type ListEmployeesQuery = z.infer<typeof listEmployeesQuerySchema>;
