/** Attendance marking vocabulary — one record per employee per business date. */
export const ATTENDANCE_STATUS = {
  PRESENT: 'PRESENT',
  ABSENT: 'ABSENT',
  HALF_DAY: 'HALF_DAY',
} as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUS)[keyof typeof ATTENDANCE_STATUS];

export const ALL_ATTENDANCE_STATUSES: AttendanceStatus[] = Object.values(ATTENDANCE_STATUS);
