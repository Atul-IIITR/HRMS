import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Users, UserCheck, UserX, Clock, CalendarClock, CalendarDays, Palmtree } from 'lucide-react';
import { apiGet } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';
import { StatTile, Card, CardHeader, CardBody } from '../../components/ui/Card';
import { LoadingState, ErrorState } from '../../components/ui/Feedback';
import { LeaveStatusBadge } from '../../components/ui/Badge';
import type { Holiday, LeaveBalance, LeaveRequest } from '../../types';

interface DashboardData {
  role: string;
  headcount?: number;
  teamHeadcount?: number;
  attendanceToday?: { present: number; absent: number; halfDay: number; unmarked: number; isWorkingDay: boolean };
  pendingApprovals?: number;
  recentLeave?: (LeaveRequest & { employeeName?: string })[];
  myBalance?: LeaveBalance;
  upcomingHolidays?: Holiday[];
  monthlyAttendance?: { present: number; absent: number; halfDay: number; unmarked: number; workingDays: number };
}

export function DashboardPage() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiGet<DashboardData>('/dashboard'),
  });

  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Welcome back, {user?.firstName} 👋</h2>
        <p className="mt-0.5 text-sm text-slate-500">Here’s what’s happening across your workspace today.</p>
      </div>

      {data.role === 'HR_ADMIN' && <HrView data={data} />}
      {data.role === 'MANAGER' && <ManagerView data={data} />}
      {data.role === 'EMPLOYEE' && <EmployeeView data={data} />}
    </div>
  );
}

function AttendanceRow({ a }: { a: NonNullable<DashboardData['attendanceToday']> }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      <StatTile label="Present" value={a.present} accent="text-emerald-600" icon={<UserCheck className="h-5 w-5" />} />
      <StatTile label="Absent" value={a.absent} accent="text-red-600" icon={<UserX className="h-5 w-5" />} />
      <StatTile label="Half-day" value={a.halfDay} accent="text-amber-600" icon={<Clock className="h-5 w-5" />} />
      <StatTile
        label={a.isWorkingDay ? 'Unmarked' : 'Weekend'}
        value={a.isWorkingDay ? a.unmarked : '—'}
        icon={<CalendarClock className="h-5 w-5" />}
      />
    </div>
  );
}

function RecentLeave({ items }: { items: DashboardData['recentLeave'] }) {
  return (
    <Card>
      <CardHeader title="Recent leave requests" />
      <CardBody className="p-0">
        {!items || items.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-slate-500">No recent requests.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((l) => (
              <li key={l.id} className="flex items-center justify-between px-5 py-3 text-sm">
                <div>
                  <p className="font-medium text-slate-700">{l.employeeName ?? 'You'}</p>
                  <p className="text-xs text-slate-500">
                    {l.leaveType} · {l.totalDays} day(s)
                  </p>
                </div>
                <LeaveStatusBadge status={l.status} />
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function BalanceCards({ balance }: { balance?: LeaveBalance }) {
  if (!balance) return null;
  return (
    <div className="grid grid-cols-2 gap-4">
      {balance.balances.map((b) => (
        <StatTile
          key={b.leaveType}
          label={`${b.leaveType} available (${balance.year})`}
          value={b.available}
          hint={`Entitlement ${b.entitlement} · used ${b.used} · pending ${b.reserved}`}
          icon={<CalendarDays className="h-5 w-5" />}
        />
      ))}
    </div>
  );
}

function HrView({ data }: { data: DashboardData }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatTile label="Headcount" value={data.headcount ?? 0} icon={<Users className="h-5 w-5" />} />
        <StatTile
          label="Pending approvals"
          value={data.pendingApprovals ?? 0}
          accent="text-amber-600"
          icon={<CalendarClock className="h-5 w-5" />}
        />
        <StatTile label="Present today" value={data.attendanceToday?.present ?? 0} accent="text-emerald-600" icon={<UserCheck className="h-5 w-5" />} />
        <StatTile label="Unmarked today" value={data.attendanceToday?.isWorkingDay ? data.attendanceToday?.unmarked ?? 0 : '—'} icon={<Clock className="h-5 w-5" />} />
      </div>
      {data.attendanceToday && <AttendanceRow a={data.attendanceToday} />}
      <RecentLeave items={data.recentLeave} />
    </div>
  );
}

function ManagerView({ data }: { data: DashboardData }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatTile label="Team size" value={data.teamHeadcount ?? 0} icon={<Users className="h-5 w-5" />} />
        <StatTile label="Pending approvals" value={data.pendingApprovals ?? 0} accent="text-amber-600" icon={<CalendarClock className="h-5 w-5" />} />
        <StatTile label="Present today" value={data.attendanceToday?.present ?? 0} accent="text-emerald-600" icon={<UserCheck className="h-5 w-5" />} />
        <StatTile label="Absent today" value={data.attendanceToday?.absent ?? 0} accent="text-red-600" icon={<UserX className="h-5 w-5" />} />
      </div>
      <BalanceCards balance={data.myBalance} />
      <Link to="/approvals" className="inline-block text-sm font-medium text-brand-600 hover:underline">
        Go to approvals →
      </Link>
    </div>
  );
}

function EmployeeView({ data }: { data: DashboardData }) {
  return (
    <div className="space-y-6">
      <BalanceCards balance={data.myBalance} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <RecentLeave items={data.recentLeave} />
        <Card>
          <CardHeader title="Upcoming holidays" />
          <CardBody className="p-0">
            {!data.upcomingHolidays || data.upcomingHolidays.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm text-slate-500">No upcoming holidays.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.upcomingHolidays.map((h) => (
                  <li key={h.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <Palmtree className="h-4 w-4 text-emerald-500" />
                    <span className="flex-1 text-slate-700">{h.name}</span>
                    <span className="text-xs text-slate-500">{h.date}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
