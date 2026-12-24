import { z } from 'zod';
import { LEAVE_STATUS, LEAVE_TYPES } from '../../constants/leave-rules';
import { dateOnlySchema, objectIdSchema, paginationQuerySchema } from '../../utils/validators';

const leaveTypeEnum = z.enum([LEAVE_TYPES.CASUAL, LEAVE_TYPES.SICK]);

export const applyLeaveSchema = z.object({
  leaveType: leaveTypeEnum,
  startDate: dateOnlySchema,
  endDate: dateOnlySchema,
  reason: z.string().trim().min(3, 'Please give a short reason.').max(500),
});

export const previewLeaveSchema = z.object({
  leaveType: leaveTypeEnum,
  startDate: dateOnlySchema,
  endDate: dateOnlySchema,
});

export const reviewLeaveSchema = z.object({
  remarks: z.string().trim().max(500).optional(),
});

export const leaveIdParamSchema = z.object({ id: objectIdSchema });

export const listLeaveQuerySchema = paginationQuerySchema.extend({
  view: z.enum(['mine', 'approvals']).default('mine'),
  status: z
    .enum([
      LEAVE_STATUS.PENDING,
      LEAVE_STATUS.APPROVED,
      LEAVE_STATUS.REJECTED,
      LEAVE_STATUS.CANCELLED,
    ])
    .optional(),
  leaveType: leaveTypeEnum.optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

export const balanceQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

export type ApplyLeaveInput = z.infer<typeof applyLeaveSchema>;
export type ListLeaveQuery = z.infer<typeof listLeaveQuerySchema>;
