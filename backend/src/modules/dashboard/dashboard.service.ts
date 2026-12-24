import mongoose from 'mongoose';
import { Employee } from '../employees/employee.model';
import { Attendance } from '../attendance/attendance.model';
import { LeaveRequest } from '../leave/leave.model';
import { getBalance } from '../leave/leave.service';
import { upcomingHolidays } from '../holidays/holiday.service';
import { getMonthly } from '../attendance/attendance.service';
import { env } from '../../config/env';
import { ROLES } from '../../constants/roles';
import { LEAVE_STATUS } from '../../constants/leave-rules';
import { ATTENDANCE_STATUS } from '../../constants/attendance';
import { getBusinessMonth, getLeaveYear, isWeekend, todayBusinessDate } from '../../utils/date';
import type { AuthUser } from '../../types/auth';

/** Breakdown of today's attendance for a set of (active) employees. */
async function attendanceToday(employeeIds: mongoose.Types.ObjectId[], today: Date) {
  const base = { present: 0, absent: 0, halfDay: 0, marked: 0 };
  if (employeeIds.length === 0) return { ...base, unmarked: 0, isWorkingDay: !isWeekend(today) };

  const rows = await Attendance.aggregate([
    { $match: { employeeId: { $in: employeeIds }, date: today } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  for (const r of rows) {
    if (r._id === ATTENDANCE_STATUS.PRESENT) base.present = r.count;
    else if (r._id === ATTENDANCE_STATUS.ABSENT) base.absent = r.count;
    else if (r._id === ATTENDANCE_STATUS.HALF_DAY) base.halfDay = r.count;
  }
  base.marked = base.present + base.absent + base.halfDay;
  const isWorkingDay = !isWeekend(today);
  const unmarked = isWorkingDay ? Math.max(0, employeeIds.length - base.marked) : 0;
  return { ...base, unmarked, isWorkingDay };
}

async function recentLeave(filter: Record<string, unknown>, limit = 6) {
  const docs = await LeaveRequest.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
  const ids = [...new Set(docs.map((d) => String(d.employeeId)))];
  const emps = await Employee.find({ _id: { $in: ids } }).select('firstName lastName').lean();
  const nameById = new Map(emps.map((e) => [String(e._id), `${e.firstName} ${e.lastName}`]));
  return docs.map((d) => ({
    id: String(d._id),
    employeeName: nameById.get(String(d.employeeId)) ?? 'Unknown',
    leaveType: d.leaveType,
    status: d.status,
    totalDays: d.totalDays,
    createdAt: d.createdAt,
  }));
}

export async function getDashboard(actor: AuthUser) {
  const today = todayBusinessDate(env.COMPANY_TIMEZONE);

  if (actor.role === ROLES.HR_ADMIN) {
    const activeEmployees = await Employee.find({ isActive: true }).select('_id').lean();
    const ids = activeEmployees.map((e) => e._id);
    const [attendance, pendingApprovals, recent] = await Promise.all([
      attendanceToday(ids, today),
      LeaveRequest.countDocuments({ status: LEAVE_STATUS.PENDING }),
      recentLeave({}),
    ]);
    return {
      role: actor.role,
      headcount: ids.length,
      attendanceToday: attendance,
      pendingApprovals,
      recentLeave: recent,
    };
  }

  if (actor.role === ROLES.MANAGER) {
    const reports = await Employee.find({ managerId: actor.id, isActive: true }).select('_id').lean();
    const ids = reports.map((r) => r._id);
    const [attendance, pendingApprovals, balance] = await Promise.all([
      attendanceToday(ids, today),
      LeaveRequest.countDocuments({ employeeId: { $in: ids }, status: LEAVE_STATUS.PENDING }),
      getBalance(actor.id),
    ]);
    return {
      role: actor.role,
      teamHeadcount: ids.length,
      attendanceToday: attendance,
      pendingApprovals,
      myBalance: balance,
    };
  }

  // EMPLOYEE
  const [balance, holidays, monthly, recent] = await Promise.all([
    getBalance(actor.id),
    upcomingHolidays(today, 5),
    getMonthly(actor, actor.id, getLeaveYear(today), getBusinessMonth(today)),
    recentLeave({ employeeId: new mongoose.Types.ObjectId(actor.id) }),
  ]);
  return {
    role: actor.role,
    myBalance: balance,
    upcomingHolidays: holidays,
    monthlyAttendance: monthly.summary,
    recentLeave: recent,
  };
}
