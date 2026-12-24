import { describe, it, expect } from 'vitest';
import { countWorkingDays, parseBusinessDate, isWeekend, monthsElapsedInclusive } from '../../src/utils/date';

const d = (s: string) => parseBusinessDate(s);

describe('countWorkingDays (excludes weekends + holidays, inclusive range)', () => {
  it('counts a plain Mon–Fri week as 5 working days', () => {
    // 2026-01-05 (Mon) .. 2026-01-09 (Fri)
    expect(countWorkingDays(d('2026-01-05'), d('2026-01-09'), new Set())).toBe(5);
  });

  it('excludes the weekend inside a range', () => {
    // 2026-01-05 (Mon) .. 2026-01-11 (Sun): 5 weekdays, Sat+Sun excluded.
    expect(countWorkingDays(d('2026-01-05'), d('2026-01-11'), new Set())).toBe(5);
  });

  it('excludes a holiday that falls on a weekday', () => {
    // Republic Day 2026-01-26 is a Monday.
    const holidays = new Set(['2026-01-26']);
    // 2026-01-26 (Mon) .. 2026-01-30 (Fri) = 5 weekdays, minus 1 holiday = 4.
    expect(countWorkingDays(d('2026-01-26'), d('2026-01-30'), holidays)).toBe(4);
  });

  it('does NOT double-count a holiday that falls on a weekend', () => {
    // Suppose a holiday on 2026-01-10 (Saturday). It is already excluded as a weekend.
    expect(isWeekend(d('2026-01-10'))).toBe(true);
    const holidays = new Set(['2026-01-10']);
    // 2026-01-05 (Mon)..2026-01-11 (Sun): still 5 working days, not 4.
    expect(countWorkingDays(d('2026-01-05'), d('2026-01-11'), holidays)).toBe(5);
  });

  it('returns 0 for a weekend-only range', () => {
    // 2026-01-10 (Sat) .. 2026-01-11 (Sun)
    expect(countWorkingDays(d('2026-01-10'), d('2026-01-11'), new Set())).toBe(0);
  });

  it('counts a single working day', () => {
    expect(countWorkingDays(d('2026-01-06'), d('2026-01-06'), new Set())).toBe(1);
  });
});

describe('monthsElapsedInclusive', () => {
  it('counts the joining month and the reference month inclusively', () => {
    expect(monthsElapsedInclusive(d('2026-03-10'), d('2026-05-20'))).toBe(3);
  });
  it('is 1 within the same month', () => {
    expect(monthsElapsedInclusive(d('2026-03-10'), d('2026-03-25'))).toBe(1);
  });
  it('is 0 when the reference precedes joining', () => {
    expect(monthsElapsedInclusive(d('2026-03-10'), d('2026-02-01'))).toBe(0);
  });
});
