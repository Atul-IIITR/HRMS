import { Holiday } from './holiday.model';
import { formatBusinessDate, parseBusinessDate } from '../../utils/date';

/** List holidays, optionally filtered to a calendar year, sorted ascending. */
export async function listHolidays(year?: number) {
  const filter: Record<string, unknown> = {};
  if (year) {
    filter.date = {
      $gte: new Date(Date.UTC(year, 0, 1)),
      $lte: new Date(Date.UTC(year, 11, 31)),
    };
  }
  const holidays = await Holiday.find(filter).sort({ date: 1 }).lean();
  return holidays.map((h) => ({
    id: String(h._id),
    name: h.name,
    date: formatBusinessDate(h.date),
  }));
}

/** Upcoming holidays on/after a reference date (for the employee dashboard). */
export async function upcomingHolidays(from: Date, limit = 5) {
  const holidays = await Holiday.find({ date: { $gte: from } })
    .sort({ date: 1 })
    .limit(limit)
    .lean();
  return holidays.map((h) => ({ id: String(h._id), name: h.name, date: formatBusinessDate(h.date) }));
}

/**
 * Set of 'YYYY-MM-DD' holiday keys covering an inclusive date span.
 * The leave engine uses this to exclude holidays from working-day counts — one
 * indexed range query, never a per-date lookup.
 */
export async function getHolidayKeySet(start: Date, end: Date): Promise<Set<string>> {
  const holidays = await Holiday.find({
    date: { $gte: parseBusinessDate(start), $lte: parseBusinessDate(end) },
  })
    .select('date')
    .lean();
  return new Set(holidays.map((h) => formatBusinessDate(h.date)));
}
