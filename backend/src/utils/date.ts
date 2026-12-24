import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

/**
 * DATE STRATEGY (documented decision — see docs/BUSINESS_RULES.md):
 *
 * Date-only business fields (leave start/end, attendance date, holiday date) are
 * stored as **UTC midnight of the calendar date** (e.g. "2026-01-15" -> 2026-01-15T00:00:00.000Z).
 * All weekend/holiday math uses UTC getters, so it is deterministic and free of timezone drift.
 *
 * The company timezone (COMPANY_TIMEZONE, default Asia/Kolkata) is used ONLY to decide
 * what "today" is for business purposes. System event timestamps (createdAt, reviewedAt)
 * remain real UTC instants via Mongoose timestamps.
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Parse a 'YYYY-MM-DD' string or Date into a UTC-midnight Date for its calendar day. */
export function parseBusinessDate(input: string | Date): Date {
  if (input instanceof Date) {
    return new Date(Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate()));
  }
  if (!DATE_ONLY.test(input)) {
    throw new Error(`Invalid date format: "${input}". Expected YYYY-MM-DD.`);
  }
  const [y, m, d] = input.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    throw new Error(`Invalid calendar date: "${input}".`);
  }
  return date;
}

/** Format a Date as 'YYYY-MM-DD' using its UTC calendar day. */
export function formatBusinessDate(date: Date): string {
  return dayjs(date).utc().format('YYYY-MM-DD');
}

/** Today's business date (calendar day in the company timezone) as a UTC-midnight Date. */
export function todayBusinessDate(timeZone: string): Date {
  const local = dayjs().tz(timeZone);
  return new Date(Date.UTC(local.year(), local.month(), local.date()));
}

/** Calendar year of a business date. */
export function getLeaveYear(date: Date): number {
  return date.getUTCFullYear();
}

/** 1-based month (1..12) of a business date. */
export function getBusinessMonth(date: Date): number {
  return date.getUTCMonth() + 1;
}

/** Saturday (6) or Sunday (0) in UTC. */
export function isWeekend(date: Date): boolean {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
}

/** Inclusive list of calendar dates from start to end (UTC-midnight Dates). */
export function eachDateInclusive(start: Date, end: Date): Date[] {
  const dates: Date[] = [];
  const cursor = parseBusinessDate(start);
  const last = parseBusinessDate(end);
  while (cursor.getTime() <= last.getTime()) {
    dates.push(new Date(cursor.getTime()));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

/**
 * Deterministic working-day count: inclusive range minus Saturdays, Sundays and holidays.
 * Weekends that coincide with a holiday are not double-counted (each day excluded once).
 *
 * @param holidayKeys Set of 'YYYY-MM-DD' strings for company holidays.
 */
export function countWorkingDays(start: Date, end: Date, holidayKeys: Set<string>): number {
  let count = 0;
  for (const date of eachDateInclusive(start, end)) {
    if (isWeekend(date)) continue;
    if (holidayKeys.has(formatBusinessDate(date))) continue;
    count += 1;
  }
  return count;
}

/** Number of calendar months from a joining date through a reference date, inclusive of both months. */
export function monthsElapsedInclusive(joiningDate: Date, reference: Date): number {
  if (reference.getTime() < joiningDate.getTime()) return 0;
  const months =
    (reference.getUTCFullYear() - joiningDate.getUTCFullYear()) * 12 +
    (reference.getUTCMonth() - joiningDate.getUTCMonth()) +
    1;
  return Math.max(0, months);
}

/** First and last UTC-midnight dates of a given month (1-based). */
export function monthBounds(year: number, month: number): { start: Date; end: Date } {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0)); // day 0 of next month = last day of this month
  return { start, end };
}
