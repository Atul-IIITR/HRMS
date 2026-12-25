import mongoose, { type ClientSession } from 'mongoose';
import { LeaveRequest, type LeaveRequestDoc } from './leave.model';
import { Employee } from '../employees/employee.model';
import { getHolidayKeySet } from '../holidays/holiday.service';
import { withTransaction } from '../../lib/transaction';
import { ApiError } from '../../lib/api-error';
import { env } from '../../config/env';
import { ROLES } from '../../constants/roles';
import {
  ACTIVE_LEAVE_STATUSES,
  ALLOWED_STATUS_TRANSITIONS,
  LEAVE_STATUS,
  LEAVE_TYPES,
  type LeaveStatus,
  type LeaveType,
} from '../../constants/leave-rules';
import {
  computeAvailable,
  entitlementFor,
  rangesOverlap,
  validateLeaveRange,
} from './leave.engine';
import {
  countWorkingDays,
  formatBusinessDate,
  getLeaveYear,
  parseBusinessDate,
  todayBusinessDate,
} from '../../utils/date';
import type { AuthUser } from '../../types/auth';
import type { ApplyLeaveInput, ListLeaveQuery } from './leave.validation';

interface TypeBalance {
  leaveType: LeaveType;
  entitlement: number;
  used: number; // approved days
  reserved: number; // pending days
  available: number;
}

/**
 * Dynamic balance for an employee/year, derived entirely from leave records
 * (no mutable counters). Optionally runs inside a transaction session so apply/
 * approve see a consistent snapshot.
 */
async function computeBalances(
  employeeId: string,
  joiningDate: Date,
  year: number,
  asOf: Date,
  session?: ClientSession,
): Promise<Record<LeaveType, TypeBalance>> {
  const pipeline = [
    {
      $match: {
        employeeId: new mongoose.Types.ObjectId(employeeId),
        leaveYear: year,
        status: { $in: ACTIVE_LEAVE_STATUSES },
      },
    },
    { $group: { _id: { leaveType: '$leaveType', status: '$status' }, days: { $sum: '$totalDays' } } },
  ];
  const rows = await LeaveRequest.aggregate(pipeline).session(session ?? null);

  const tally: Record<string, { used: number; reserved: number }> = {
    [LEAVE_TYPES.CASUAL]: { used: 0, reserved: 0 },
    [LEAVE_TYPES.SICK]: { used: 0, reserved: 0 },
  };
  for (const row of rows) {
    const bucket = tally[row._id.leaveType];
    if (!bucket) continue;
    if (row._id.status === LEAVE_STATUS.APPROVED) bucket.used += row.days;
    else if (row._id.status === LEAVE_STATUS.PENDING) bucket.reserved += row.days;
  }

  const build = (type: LeaveType): TypeBalance => {
    const entitlement = entitlementFor(type, joiningDate, year, asOf);
    const { used, reserved } = tally[type];
    return { leaveType: type, entitlement, used, reserved, available: computeAvailable(entitlement, used, reserved) };
  };

  return { [LEAVE_TYPES.CASUAL]: build(LEAVE_TYPES.CASUAL), [LEAVE_TYPES.SICK]: build(LEAVE_TYPES.SICK) };
}

function serializeLeave(doc: LeaveRequestDoc, employee?: { name: string; employeeCode: string }) {
  return {
    id: String(doc._id),
    employeeId: String(doc.employeeId),
    employee,
    leaveType: doc.leaveType,
    startDate: formatBusinessDate(doc.startDate),
    endDate: formatBusinessDate(doc.endDate),
    leaveYear: doc.leaveYear,
    totalDays: doc.totalDays,
    reason: doc.reason,
    status: doc.status,
    reviewedBy: doc.reviewedBy ? String(doc.reviewedBy) : null,
    reviewedAt: doc.reviewedAt ?? null,
    reviewRemarks: doc.reviewRemarks ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/** Public balance read (no transaction). */
export async function getBalance(employeeId: string, year?: number) {
  const employee = await Employee.findById(employeeId).select('joiningDate').lean();
  if (!employee) throw ApiError.notFound('Employee not found.', 'EMPLOYEE_NOT_FOUND');
  const asOf = todayBusinessDate(env.COMPANY_TIMEZONE);
  const resolvedYear = year ?? getLeaveYear(asOf);
  const balances = await computeBalances(employeeId, employee.joiningDate, resolvedYear, asOf);
  return { year: resolvedYear, balances: Object.values(balances) };
}

/** Compute working days + resulting balance for a prospective request (no persistence). */
export async function previewLeave(
  actor: AuthUser,
  input: { leaveType: LeaveType; startDate: string; endDate: string },
) {
  const employee = await Employee.findById(actor.id).select('joiningDate').lean();
  if (!employee) throw ApiError.notFound('Employee not found.', 'EMPLOYEE_NOT_FOUND');

  const rangeCheck = validateLeaveRange(input.startDate, input.endDate, employee.joiningDate);
  if (!rangeCheck.ok) throw ApiError.badRequest(rangeCheck.message!, rangeCheck.code);

  const start = parseBusinessDate(input.startDate);
  const end = parseBusinessDate(input.endDate);
  const holidayKeys = await getHolidayKeySet(start, end);
  const totalDays = countWorkingDays(start, end, holidayKeys);

  const asOf = todayBusinessDate(env.COMPANY_TIMEZONE);
  const year = getLeaveYear(start);
  const balances = await computeBalances(actor.id, employee.joiningDate, year, asOf);
  const typeBalance = balances[input.leaveType];

  return {
    totalDays,
    workingDaysZero: totalDays === 0,
    balance: typeBalance,
    projectedAvailable: Math.max(0, typeBalance.available - totalDays),
  };
}

/**
 * Apply for leave. Runs inside a transaction and serializes concurrent requests
 * for the SAME employee by atomically bumping employee.leaveVersion — so two
 * simultaneous applies cannot both read a stale balance and overdraw it.
 */
export async function applyLeave(actor: AuthUser, input: ApplyLeaveInput) {
  const employee = await Employee.findById(actor.id).select('joiningDate').lean();
  if (!employee) throw ApiError.notFound('Employee not found.', 'EMPLOYEE_NOT_FOUND');

  const rangeCheck = validateLeaveRange(input.startDate, input.endDate, employee.joiningDate);
  if (!rangeCheck.ok) throw ApiError.badRequest(rangeCheck.message!, rangeCheck.code);

  const start = parseBusinessDate(input.startDate);
  const end = parseBusinessDate(input.endDate);
  const year = getLeaveYear(start);
  const holidayKeys = await getHolidayKeySet(start, end);
  const totalDays = countWorkingDays(start, end, holidayKeys);
  if (totalDays === 0) {
    throw ApiError.badRequest(
      'The selected range has no working days (weekends/holidays only).',
      'ZERO_WORKING_DAYS',
    );
  }

  const asOf = todayBusinessDate(env.COMPANY_TIMEZONE);

  const created = await withTransaction(async (session) => {
    // (1) Serialize on the employee document — concurrent leave ops contend here.
    await Employee.updateOne({ _id: actor.id }, { $inc: { leaveVersion: 1 } }, { session });

    // (2) Overlap check across BOTH leave types, active statuses only.
    const sameYear = await LeaveRequest.find({
      employeeId: actor.id,
      leaveYear: year,
      status: { $in: ACTIVE_LEAVE_STATUSES },
    })
      .select('startDate endDate')
      .session(session)
      .lean();

    const overlaps = sameYear.some((r) => rangesOverlap(start, end, r.startDate, r.endDate));
    if (overlaps) {
      throw ApiError.conflict(
        'This request overlaps an existing pending or approved leave.',
        'OVERLAPPING_LEAVE',
      );
    }

    // (3) Balance check — pending reserves balance immediately.
    const balances = await computeBalances(actor.id, employee.joiningDate, year, asOf, session);
    const available = balances[input.leaveType].available;
    if (totalDays > available) {
      throw ApiError.badRequest(
        `Insufficient ${input.leaveType.toLowerCase()} leave balance. Requested ${totalDays}, available ${available}.`,
        'INSUFFICIENT_LEAVE_BALANCE',
      );
    }

    // (4) Create the pending request with an initial audit entry.
    const [doc] = await LeaveRequest.create(
      [
        {
          employeeId: new mongoose.Types.ObjectId(actor.id),
          leaveType: input.leaveType,
          startDate: start,
          endDate: end,
          leaveYear: year,
          totalDays,
          reason: input.reason,
          status: LEAVE_STATUS.PENDING,
          statusHistory: [
            {
              previousStatus: null,
              newStatus: LEAVE_STATUS.PENDING,
              changedBy: new mongoose.Types.ObjectId(actor.id),
              changedAt: new Date(),
            },
          ],
        },
      ],
      { session },
    );
    return doc;
  });

  return serializeLeave(created);
}

async function directReportIds(managerId: string): Promise<mongoose.Types.ObjectId[]> {
  const reports = await Employee.find({ managerId }).select('_id').lean();
  return reports.map((r) => r._id);
}

export async function listLeave(actor: AuthUser, query: ListLeaveQuery) {
  const filter: Record<string, unknown> = {};

  if (query.view === 'approvals') {
    if (actor.role === ROLES.EMPLOYEE) throw ApiError.forbidden();
    if (actor.role === ROLES.MANAGER) {
      filter.employeeId = { $in: await directReportIds(actor.id) };
    }
    // HR_ADMIN: no employee scoping (company-wide)
  } else {
    filter.employeeId = new mongoose.Types.ObjectId(actor.id);
  }

  if (query.status) filter.status = query.status;
  if (query.leaveType) filter.leaveType = query.leaveType;
  if (query.year) filter.leaveYear = query.year;

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    LeaveRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit).lean(),
    LeaveRequest.countDocuments(filter),
  ]);

  // Attach employee display info for the approvals view (single batched lookup, no N+1).
  let employeeMap = new Map<string, { name: string; employeeCode: string }>();
  if (query.view === 'approvals') {
    const ids = [...new Set(docs.map((d) => String(d.employeeId)))];
    const emps = await Employee.find({ _id: { $in: ids } })
      .select('firstName lastName employeeCode')
      .lean();
    employeeMap = new Map(
      emps.map((e) => [
        String(e._id),
        { name: `${e.firstName} ${e.lastName}`, employeeCode: e.employeeCode },
      ]),
    );
  }

  const items = docs.map((d) => serializeLeave(d as LeaveRequestDoc, employeeMap.get(String(d.employeeId))));
  return { items, meta: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) || 1 } };
}

/** Load a request with ownership/scoping enforced. */
export async function getLeaveById(actor: AuthUser, id: string) {
  const doc = await LeaveRequest.findById(id).lean();
  if (!doc) throw ApiError.notFound('Leave request not found.', 'LEAVE_NOT_FOUND');

  const isOwner = String(doc.employeeId) === actor.id;
  if (actor.role === ROLES.EMPLOYEE && !isOwner) throw ApiError.forbidden();
  if (actor.role === ROLES.MANAGER && !isOwner) {
    const emp = await Employee.findById(doc.employeeId).select('managerId').lean();
    if (!emp || String(emp.managerId) !== actor.id) throw ApiError.forbidden();
  }
  return serializeLeave(doc as LeaveRequestDoc);
}

/** Verify a manager/HR may review a given request (not their own; manager only their reports). */
async function assertCanReview(actor: AuthUser, leave: LeaveRequestDoc): Promise<void> {
  if (String(leave.employeeId) === actor.id) {
    throw ApiError.forbidden('You cannot review your own leave request.', 'SELF_REVIEW');
  }
  if (actor.role === ROLES.HR_ADMIN) return;
  if (actor.role === ROLES.MANAGER) {
    const emp = await Employee.findById(leave.employeeId).select('managerId').lean();
    if (!emp || String(emp.managerId) !== actor.id) {
      throw ApiError.forbidden('You can only review your direct reports’ leave.', 'NOT_YOUR_REPORT');
    }
    return;
  }
  throw ApiError.forbidden();
}

/**
 * Conditional, transactional status transition. The update is guarded by the
 * expected current status, so concurrent approve/reject/cancel cannot both apply
 * (the second finds no matching document and is rejected) — balances stay correct.
 */
async function transition(
  leaveId: string,
  from: LeaveStatus,
  to: LeaveStatus,
  actor: AuthUser,
  remarks: string | undefined,
  review: boolean,
) {
  if (!ALLOWED_STATUS_TRANSITIONS[from].includes(to)) {
    throw ApiError.badRequest(`Cannot change status from ${from} to ${to}.`, 'INVALID_TRANSITION');
  }

  return withTransaction(async (session) => {
    const now = new Date();

    // Fields to set. For approve/reject we also record who reviewed it and when.
    const fieldsToSet: Record<string, unknown> = { status: to };
    if (review) {
      fieldsToSet.reviewedBy = new mongoose.Types.ObjectId(actor.id);
      fieldsToSet.reviewedAt = now;
      fieldsToSet.reviewRemarks = remarks ?? null;
    }

    const historyEntry = {
      previousStatus: from,
      newStatus: to,
      changedBy: new mongoose.Types.ObjectId(actor.id),
      remarks,
      changedAt: now,
    };

    // Only updates the row if it is STILL in the `from` status (concurrency guard).
    const doc = await LeaveRequest.findOneAndUpdate(
      { _id: leaveId, status: from },
      { $set: fieldsToSet, $push: { statusHistory: historyEntry } },
      { new: true, session },
    );
    if (!doc) {
      throw ApiError.conflict(
        'This request is no longer in the expected state (it may have just been updated).',
        'STALE_LEAVE_STATE',
      );
    }

    // Serialize against concurrent applies for the same employee.
    await Employee.updateOne({ _id: doc.employeeId }, { $inc: { leaveVersion: 1 } }, { session });
    return doc;
  });
}

export async function approveLeave(actor: AuthUser, id: string, remarks?: string) {
  const leave = await LeaveRequest.findById(id).lean();
  if (!leave) throw ApiError.notFound('Leave request not found.', 'LEAVE_NOT_FOUND');
  await assertCanReview(actor, leave as LeaveRequestDoc);
  const doc = await transition(id, LEAVE_STATUS.PENDING, LEAVE_STATUS.APPROVED, actor, remarks, true);
  return serializeLeave(doc.toObject() as LeaveRequestDoc);
}

export async function rejectLeave(actor: AuthUser, id: string, remarks?: string) {
  const leave = await LeaveRequest.findById(id).lean();
  if (!leave) throw ApiError.notFound('Leave request not found.', 'LEAVE_NOT_FOUND');
  await assertCanReview(actor, leave as LeaveRequestDoc);
  const doc = await transition(id, LEAVE_STATUS.PENDING, LEAVE_STATUS.REJECTED, actor, remarks, true);
  return serializeLeave(doc.toObject() as LeaveRequestDoc);
}

/**
 * Cancellation. The owner may cancel their own request; HR may cancel any.
 * PENDING cancels freely. APPROVED can be cancelled only if it has not started yet
 * (startDate strictly in the future), documented decision — see README.
 */
export async function cancelLeave(actor: AuthUser, id: string, remarks?: string) {
  const leave = await LeaveRequest.findById(id).lean();
  if (!leave) throw ApiError.notFound('Leave request not found.', 'LEAVE_NOT_FOUND');

  const isOwner = String(leave.employeeId) === actor.id;
  if (!isOwner && actor.role !== ROLES.HR_ADMIN) throw ApiError.forbidden();

  if (leave.status === LEAVE_STATUS.APPROVED) {
    const today = todayBusinessDate(env.COMPANY_TIMEZONE);
    if (leave.startDate.getTime() <= today.getTime()) {
      throw ApiError.badRequest(
        'Approved leave can only be cancelled before it starts.',
        'CANCEL_WINDOW_CLOSED',
      );
    }
  } else if (leave.status !== LEAVE_STATUS.PENDING) {
    throw ApiError.badRequest(`A ${leave.status.toLowerCase()} request cannot be cancelled.`, 'INVALID_TRANSITION');
  }

  const doc = await transition(id, leave.status, LEAVE_STATUS.CANCELLED, actor, remarks, false);
  return serializeLeave(doc.toObject() as LeaveRequestDoc);
}
