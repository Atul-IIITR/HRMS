/**
 * Leave policy constants — the single source of truth for the leave engine.
 *
 * These encode the mandatory assessment rules (section 3 of the brief):
 *   - Casual leave: 12 days/year, accrued 1 per month, no carry-forward.
 *   - Sick leave:   8 days/year, credited on 1 January (pro-rated for mid-year joiners).
 *
 * Changing policy = changing these numbers in one place; no business logic duplicates them.
 */
export const LEAVE_TYPES = {
  CASUAL: 'CASUAL',
  SICK: 'SICK',
} as const;

export type LeaveType = (typeof LEAVE_TYPES)[keyof typeof LEAVE_TYPES];

export const LEAVE_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const;

export type LeaveStatus = (typeof LEAVE_STATUS)[keyof typeof LEAVE_STATUS];

/** Statuses that still reserve/consume balance (used by the balance calculation). */
export const ACTIVE_LEAVE_STATUSES: LeaveStatus[] = [LEAVE_STATUS.PENDING, LEAVE_STATUS.APPROVED];

/** Terminal statuses that release balance. */
export const TERMINAL_LEAVE_STATUSES: LeaveStatus[] = [
  LEAVE_STATUS.REJECTED,
  LEAVE_STATUS.CANCELLED,
];

export const LEAVE_ENTITLEMENT = {
  /** Casual: 12/year == 1 credited per completed/current month. */
  CASUAL_ANNUAL: 12,
  CASUAL_PER_MONTH: 1,
  /** Sick: 8/year, credited up-front on 1 Jan; pro-rated for mid-year joiners. */
  SICK_ANNUAL: 8,
} as const;

/**
 * Allowed leave status transitions. Any transition not listed here is rejected,
 * which prevents double-approval / double-cancel from corrupting balances.
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<LeaveStatus, LeaveStatus[]> = {
  PENDING: [LEAVE_STATUS.APPROVED, LEAVE_STATUS.REJECTED, LEAVE_STATUS.CANCELLED],
  APPROVED: [LEAVE_STATUS.CANCELLED],
  REJECTED: [],
  CANCELLED: [],
};
