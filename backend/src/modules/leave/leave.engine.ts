import { LEAVE_ENTITLEMENT, LEAVE_TYPES, type LeaveType } from '../../constants/leave-rules';
import { getLeaveYear, getBusinessMonth, parseBusinessDate } from '../../utils/date';

/**
 * PURE leave-rule functions — no database, no clock. Every number the leave engine
 * relies on is derived here from (joiningDate, leaveYear, asOf). This is what the
 * unit tests in tests/unit/leave-engine.test.ts pin down.
 *
 * All dates are UTC-midnight business dates (see utils/date.ts).
 */

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Casual leave entitlement for a given leave year, "as of" a reference date.
 * 12/year, accrued 1 per month, no carry-forward. Future months are NOT yet credited,
 * so an employee cannot consume uncredited future entitlement.
 */
export function casualEntitlement(joiningDate: Date, leaveYear: number, asOf: Date): number {
  const joinYear = getLeaveYear(joiningDate);
  if (joinYear > leaveYear) return 0; // not employed yet in that year
  const asOfYear = getLeaveYear(asOf);

  if (leaveYear < asOfYear) return LEAVE_ENTITLEMENT.CASUAL_ANNUAL; // past year fully accrued
  if (leaveYear > asOfYear) return 0; // future year not credited yet

  // leaveYear === asOfYear: accrue from the joining month (or January) through the current month.
  const startMonth = joinYear === leaveYear ? getBusinessMonth(joiningDate) : 1;
  const months = getBusinessMonth(asOf) - startMonth + 1;
  return clamp(months, 0, LEAVE_ENTITLEMENT.CASUAL_ANNUAL);
}

/**
 * Sick leave entitlement for a given leave year. 8/year, credited on 1 Jan.
 * Mid-year joiners are pro-rated: 8 * eligibleMonths / 12, floored, where the
 * joining month counts as an eligible month. (Documented decision — see README.)
 */
export function sickEntitlement(joiningDate: Date, leaveYear: number): number {
  const joinYear = getLeaveYear(joiningDate);
  if (joinYear > leaveYear) return 0;
  if (joinYear < leaveYear) return LEAVE_ENTITLEMENT.SICK_ANNUAL; // credited up-front each 1 Jan

  const eligibleMonths = 12 - getBusinessMonth(joiningDate) + 1; // joining month included
  return Math.floor((LEAVE_ENTITLEMENT.SICK_ANNUAL * eligibleMonths) / 12);
}

/** Entitlement dispatcher for a leave type. */
export function entitlementFor(
  leaveType: LeaveType,
  joiningDate: Date,
  leaveYear: number,
  asOf: Date,
): number {
  return leaveType === LEAVE_TYPES.CASUAL
    ? casualEntitlement(joiningDate, leaveYear, asOf)
    : sickEntitlement(joiningDate, leaveYear);
}

/** available = entitlement - approved - pending (reserved). Never negative. */
export function computeAvailable(entitlement: number, approved: number, pending: number): number {
  return Math.max(0, entitlement - approved - pending);
}

/** Two inclusive date ranges overlap iff aStart <= bEnd AND aEnd >= bStart. */
export function rangesOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() <= bEnd.getTime() && aEnd.getTime() >= bStart.getTime();
}

export interface DateRangeValidation {
  ok: boolean;
  code?: string;
  message?: string;
}

/**
 * Structural validation of a requested range that does not need the DB.
 * (Balance & overlap are checked against persisted data inside the transaction.)
 */
export function validateLeaveRange(
  startInput: string | Date,
  endInput: string | Date,
  joiningDate: Date,
): DateRangeValidation {
  let start: Date;
  let end: Date;
  try {
    start = parseBusinessDate(startInput);
    end = parseBusinessDate(endInput);
  } catch (err) {
    return { ok: false, code: 'INVALID_DATE', message: (err as Error).message };
  }

  if (end.getTime() < start.getTime()) {
    return { ok: false, code: 'INVALID_DATE_RANGE', message: 'End date cannot be before start date.' };
  }
  if (getLeaveYear(start) !== getLeaveYear(end)) {
    return {
      ok: false,
      code: 'CROSS_YEAR_RANGE',
      message: 'A leave request cannot span two calendar years. Please submit one request per year.',
    };
  }
  if (start.getTime() < parseBusinessDate(joiningDate).getTime()) {
    return {
      ok: false,
      code: 'BEFORE_JOINING_DATE',
      message: 'Leave cannot start before your joining date.',
    };
  }
  return { ok: true };
}
