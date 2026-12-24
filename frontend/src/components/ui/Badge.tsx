import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import type { LeaveStatus, AttendanceStatus, Role } from '../../types';

const tones: Record<string, string> = {
  gray: 'bg-slate-100 text-slate-600',
  green: 'bg-emerald-100 text-emerald-700',
  red: 'bg-red-100 text-red-700',
  amber: 'bg-amber-100 text-amber-700',
  blue: 'bg-brand-100 text-brand-700',
};

export function Badge({ tone = 'gray', children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', tones[tone])}>
      {children}
    </span>
  );
}

const leaveTone: Record<LeaveStatus, keyof typeof tones> = {
  PENDING: 'amber',
  APPROVED: 'green',
  REJECTED: 'red',
  CANCELLED: 'gray',
};
export function LeaveStatusBadge({ status }: { status: LeaveStatus }) {
  return <Badge tone={leaveTone[status]}>{status}</Badge>;
}

const attendanceTone: Record<AttendanceStatus, keyof typeof tones> = {
  PRESENT: 'green',
  ABSENT: 'red',
  HALF_DAY: 'amber',
};
export function AttendanceBadge({ status }: { status: AttendanceStatus }) {
  return <Badge tone={attendanceTone[status]}>{status.replace('_', '-')}</Badge>;
}

const roleLabel: Record<Role, string> = { HR_ADMIN: 'HR Admin', MANAGER: 'Manager', EMPLOYEE: 'Employee' };
export function RoleBadge({ role }: { role: Role }) {
  return <Badge tone={role === 'HR_ADMIN' ? 'blue' : role === 'MANAGER' ? 'amber' : 'gray'}>{roleLabel[role]}</Badge>;
}
