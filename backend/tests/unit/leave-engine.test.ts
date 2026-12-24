import { describe, it, expect } from 'vitest';
import {
  casualEntitlement,
  sickEntitlement,
  entitlementFor,
  computeAvailable,
  rangesOverlap,
  validateLeaveRange,
} from '../../src/modules/leave/leave.engine';
import { parseBusinessDate } from '../../src/utils/date';
import { LEAVE_TYPES } from '../../src/constants/leave-rules';

const d = (s: string) => parseBusinessDate(s);

/**
 * These tests pin the mandatory leave rules from the assessment. They are pure
 * (no DB, no real clock) so they are fully deterministic.
 */
describe('Casual leave accrual (12/year, 1 per month, no carry-forward)', () => {
  it('credits 1 day per elapsed month in the current year', () => {
    // Joined 2020; asOf March 2026 -> 3 months credited.
    expect(casualEntitlement(d('2020-01-10'), 2026, d('2026-03-15'))).toBe(3);
  });

  it('caps at 12 for a full year', () => {
    expect(casualEntitlement(d('2020-01-10'), 2026, d('2026-12-31'))).toBe(12);
  });

  it('does NOT credit uncredited future months', () => {
    // asOf January -> only 1 day available even if the request is later in the year.
    expect(casualEntitlement(d('2020-01-10'), 2026, d('2026-01-05'))).toBe(1);
  });

  it('accrues from the joining month for a mid-year joiner', () => {
    // Joined March 2026, asOf May 2026 -> March, April, May = 3.
    expect(casualEntitlement(d('2026-03-18'), 2026, d('2026-05-20'))).toBe(3);
  });

  it('is 0 before the employee has joined', () => {
    expect(casualEntitlement(d('2026-03-18'), 2026, d('2026-02-01'))).toBe(0);
    expect(casualEntitlement(d('2027-01-01'), 2026, d('2026-12-31'))).toBe(0);
  });

  it('resets each year (a past completed year shows full 12)', () => {
    expect(casualEntitlement(d('2020-01-10'), 2025, d('2026-03-15'))).toBe(12);
  });
});

describe('Sick leave entitlement (8/year, credited 1 Jan, pro-rated for joiners)', () => {
  it('is the full 8 for an employee who joined before the year', () => {
    expect(sickEntitlement(d('2020-05-01'), 2026)).toBe(8);
  });

  it('pro-rates for a mid-year joiner (July -> 6 eligible months -> floor(8*6/12)=4)', () => {
    expect(sickEntitlement(d('2026-07-01'), 2026)).toBe(4);
  });

  it('floors to whole days (joined December -> 1 eligible month -> floor(8/12)=0)', () => {
    expect(sickEntitlement(d('2026-12-10'), 2026)).toBe(0);
  });

  it('is 0 for a year before the employee joined', () => {
    expect(sickEntitlement(d('2026-03-01'), 2025)).toBe(0);
  });
});

describe('entitlementFor dispatcher', () => {
  it('routes CASUAL and SICK correctly', () => {
    expect(entitlementFor(LEAVE_TYPES.CASUAL, d('2020-01-01'), 2026, d('2026-04-15'))).toBe(4);
    expect(entitlementFor(LEAVE_TYPES.SICK, d('2026-07-01'), 2026, d('2026-09-01'))).toBe(4);
  });
});

describe('computeAvailable', () => {
  it('available = entitlement - approved - pending', () => {
    expect(computeAvailable(12, 3, 2)).toBe(7);
  });
  it('never goes negative', () => {
    expect(computeAvailable(12, 10, 5)).toBe(0);
  });
});

describe('rangesOverlap (inclusive)', () => {
  it('detects overlapping ranges', () => {
    expect(rangesOverlap(d('2026-01-10'), d('2026-01-15'), d('2026-01-14'), d('2026-01-20'))).toBe(true);
  });
  it('treats touching endpoints as overlap', () => {
    expect(rangesOverlap(d('2026-01-10'), d('2026-01-15'), d('2026-01-15'), d('2026-01-20'))).toBe(true);
  });
  it('returns false for disjoint ranges', () => {
    expect(rangesOverlap(d('2026-01-10'), d('2026-01-15'), d('2026-01-16'), d('2026-01-20'))).toBe(false);
  });
});

describe('validateLeaveRange', () => {
  const joining = d('2024-01-01');
  it('accepts a valid single-year range on/after joining', () => {
    expect(validateLeaveRange('2026-02-10', '2026-02-12', joining).ok).toBe(true);
  });
  it('rejects end before start', () => {
    const r = validateLeaveRange('2026-02-12', '2026-02-10', joining);
    expect(r.ok).toBe(false);
    expect(r.code).toBe('INVALID_DATE_RANGE');
  });
  it('rejects cross-year ranges', () => {
    const r = validateLeaveRange('2026-12-30', '2027-01-02', joining);
    expect(r.ok).toBe(false);
    expect(r.code).toBe('CROSS_YEAR_RANGE');
  });
  it('rejects a start before the joining date', () => {
    const r = validateLeaveRange('2023-12-20', '2023-12-21', joining);
    expect(r.ok).toBe(false);
    expect(r.code).toBe('BEFORE_JOINING_DATE');
  });
});
