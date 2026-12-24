import mongoose from 'mongoose';
import { Attendance } from './attendance.model';
import { Employee } from '../employees/employee.model';
import { getHolidayKeySet } from '../holidays/holiday.service';
import { ApiError } from '../../lib/api-error';
import { env } from '../../config/env';
import { ROLES } from '../../constants/roles';
import { ATTENDANCE_STATUS, type AttendanceStatus } from '../../constants/attendance';
import {
  eachDateInclusive,
  formatBusinessDate,
  isWeekend,
  monthBounds,
  parseBusinessDate,
  todayBusinessDate,
} from '../../utils/date';
import type { AuthUser } from '../../types/auth';

/** Ensure `actor` may read `employeeId`'s attendance (HR any, manager report/self, employee self). */
async function assertCanViewAttendance(actor: AuthUser, employeeId: string): Promise<void> {
  if (actor.role === ROLES.HR_ADMIN) return;
  if (employeeId === actor.id) return;
  if (actor.role === ROLES.MANAGER) {
    const emp = await Employee.findById(employeeId).select('managerId').lean();
    if (emp && String(emp.managerId) === actor.id) return;
  }
  throw ApiError.forbidden();
}

/** HR marks/updates attendance for an employee on a date (atomic upsert via unique index). */
export async function markAttendance(
  actor: AuthUser,
  employeeId: string,
  dateStr: string,
  status: AttendanceStatus,
) {
  const employee = await Employee.findById(employeeId).select('joiningDate isActive').lean();
  if (!employee) throw ApiError.notFound('Employee not found.', 'EMPLOYEE_NOT_FOUND');
  if (!employee.isActive) {
    throw ApiError.badRequest('Cannot mark attendance for a deactivated employee.', 'EMPLOYEE_INACTIVE');
  }

  const date = parseBusinessDate(dateStr);
  const today = todayBusinessDate(env.COMPANY_TIMEZONE);
  if (date.getTime() > today.getTime()) {
    throw ApiError.badRequest('Cannot mark attendance for a future date.', 'FUTURE_DATE');
  }
  if (date.getTime() < parseBusinessDate(employee.joiningDate).getTime()) {
    throw ApiError.badRequest('Date is before the employee’s joining date.', 'BEFORE_JOINING_DATE');
  }

  const doc = await Attendance.findOneAndUpdate(
    { employeeId: new mongoose.Types.ObjectId(employeeId), date },
    { $set: { status, markedBy: new mongoose.Types.ObjectId(actor.id) } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );

  return {
    id: String(doc._id),
    employeeId,
    date: formatBusinessDate(doc.date),
    status: doc.status,
    markedBy: String(doc.markedBy),
  };
}

type DayType = 'WORKING' | 'WEEKEND' | 'HOLIDAY' | 'PRE_JOINING' | 'FUTURE';

/** Monthly calendar + summary. Unmarked working days are reported separately (never assumed absent). */
export async function getMonthly(actor: AuthUser, employeeId: string, year: number, month: number) {
  await assertCanViewAttendance(actor, employeeId);

  const employee = await Employee.findById(employeeId).select('firstName lastName joiningDate').lean();
  if (!employee) throw ApiError.notFound('Employee not found.', 'EMPLOYEE_NOT_FOUND');

  const { start, end } = monthBounds(year, month);
  const [records, holidayKeys] = await Promise.all([
    Attendance.find({ employeeId, date: { $gte: start, $lte: end } }).select('date status').lean(),
    getHolidayKeySet(start, end),
  ]);

  const statusByDate = new Map(records.map((r) => [formatBusinessDate(r.date), r.status]));
  const joining = parseBusinessDate(employee.joiningDate);
  const today = todayBusinessDate(env.COMPANY_TIMEZONE);

  const days = eachDateInclusive(start, end).map((date) => {
    const key = formatBusinessDate(date);
    let type: DayType = 'WORKING';
    if (date.getTime() < joining.getTime()) type = 'PRE_JOINING';
    else if (date.getTime() > today.getTime()) type = 'FUTURE';
    else if (isWeekend(date)) type = 'WEEKEND';
    else if (holidayKeys.has(key)) type = 'HOLIDAY';
    return { date: key, type, status: statusByDate.get(key) ?? null };
  });

  const summary = {
    present: 0,
    absent: 0,
    halfDay: 0,
    workingDays: 0,
    unmarked: 0,
    holidays: 0,
    weekends: 0,
  };
  for (const day of days) {
    if (day.type === 'WEEKEND') summary.weekends += 1;
    else if (day.type === 'HOLIDAY') summary.holidays += 1;
    else if (day.type === 'WORKING') {
      summary.workingDays += 1;
      if (day.status === ATTENDANCE_STATUS.PRESENT) summary.present += 1;
      else if (day.status === ATTENDANCE_STATUS.ABSENT) summary.absent += 1;
      else if (day.status === ATTENDANCE_STATUS.HALF_DAY) summary.halfDay += 1;
      else summary.unmarked += 1;
    }
  }

  return {
    employee: { id: employeeId, name: `${employee.firstName} ${employee.lastName}` },
    year,
    month,
    days,
    summary,
  };
}

/** Day view: attendance for all (or a manager's team) on a given date. */
export async function getDay(actor: AuthUser, dateStr?: string) {
  const date = dateStr ? parseBusinessDate(dateStr) : todayBusinessDate(env.COMPANY_TIMEZONE);

  const employeeFilter: Record<string, unknown> = { isActive: true };
  if (actor.role === ROLES.MANAGER) employeeFilter.managerId = new mongoose.Types.ObjectId(actor.id);

  const employees = await Employee.find(employeeFilter)
    .select('firstName lastName employeeCode department')
    .sort({ firstName: 1 })
    .lean();

  const ids = employees.map((e) => e._id);
  const records = await Attendance.find({ employeeId: { $in: ids }, date })
    .select('employeeId status')
    .lean();
  const statusByEmp = new Map(records.map((r) => [String(r.employeeId), r.status]));

  return {
    date: formatBusinessDate(date),
    rows: employees.map((e) => ({
      employeeId: String(e._id),
      name: `${e.firstName} ${e.lastName}`,
      employeeCode: e.employeeCode,
      department: e.department,
      status: statusByEmp.get(String(e._id)) ?? null,
    })),
  };
}
