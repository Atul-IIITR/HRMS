import { useState } from 'react';
import { useAttendanceDay, useMarkAttendance, useMonthlyAttendance } from './attendance.api';
import { useAuth } from '../auth/AuthContext';
import { Card, CardHeader, CardBody } from '../../components/ui/Card';
import { Table, THead, TBody, Th, Td } from '../../components/ui/Table';
import { Input, Select } from '../../components/ui/Field';
import { Button } from '../../components/ui/Button';
import { AttendanceBadge } from '../../components/ui/Badge';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/Feedback';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import type { AttendanceStatus, CalendarDayType } from '../../types';

const today = new Date().toISOString().slice(0, 10);
const STATUSES: AttendanceStatus[] = ['PRESENT', 'ABSENT', 'HALF_DAY'];

export function AttendancePage() {
  const { user } = useAuth();
  const isHr = user?.role === 'HR_ADMIN';
  const toast = useToast();

  const [date, setDate] = useState(today);
  const day = useAttendanceDay(date);
  const mark = useMarkAttendance();

  const now = new Date();
  const [employeeId, setEmployeeId] = useState<string>('');
  const [year, setYear] = useState(now.getUTCFullYear());
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const monthly = useMonthlyAttendance(employeeId, year, month);

  const doMark = async (empId: string, status: AttendanceStatus) => {
    try {
      await mark.mutateAsync({ employeeId: empId, date, status });
      toast.success('Attendance updated.');
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-slate-800">Attendance</h2>

      {/* Daily view */}
      <Card>
        <CardHeader
          title="Daily attendance"
          subtitle={isHr ? 'Mark present / absent / half-day for each employee' : 'Your team’s attendance'}
          action={<Input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} className="w-auto" />}
        />
        <CardBody className="p-0">
          {day.isLoading ? (
            <LoadingState />
          ) : day.error ? (
            <ErrorState error={day.error} onRetry={day.refetch} />
          ) : !day.data?.rows.length ? (
            <EmptyState title="No employees" />
          ) : (
            <Table>
              <THead>
                <tr>
                  <Th>Employee</Th>
                  <Th>Department</Th>
                  <Th>Status</Th>
                  {isHr && <Th>Mark</Th>}
                </tr>
              </THead>
              <TBody>
                {day.data.rows.map((r) => (
                  <tr key={r.employeeId}>
                    <Td>
                      <div className="font-medium text-slate-800">{r.name}</div>
                      <div className="text-xs text-slate-500">{r.employeeCode}</div>
                    </Td>
                    <Td>{r.department}</Td>
                    <Td>{r.status ? <AttendanceBadge status={r.status} /> : <span className="text-xs text-slate-400">Unmarked</span>}</Td>
                    {isHr && (
                      <Td>
                        <div className="flex gap-1">
                          {STATUSES.map((s) => (
                            <Button
                              key={s}
                              size="sm"
                              variant={r.status === s ? 'primary' : 'secondary'}
                              onClick={() => doMark(r.employeeId, s)}
                              disabled={mark.isPending}
                            >
                              {s === 'HALF_DAY' ? 'Half' : s[0] + s.slice(1).toLowerCase()}
                            </Button>
                          ))}
                        </div>
                      </Td>
                    )}
                  </tr>
                ))}
              </TBody>
            </Table>
          )}
        </CardBody>
      </Card>

      {/* Monthly calendar */}
      <Card>
        <CardHeader
          title="Monthly calendar"
          subtitle="Per-employee monthly view"
          action={
            <div className="flex gap-2">
              <Select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className="w-auto">
                <option value="">Select employee…</option>
                {day.data?.rows.map((r) => (
                  <option key={r.employeeId} value={r.employeeId}>
                    {r.name}
                  </option>
                ))}
              </Select>
              <Select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="w-auto">
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {new Date(2000, i, 1).toLocaleString('en', { month: 'short' })}
                  </option>
                ))}
              </Select>
              <Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-24" />
            </div>
          }
        />
        <CardBody>
          {!employeeId ? (
            <EmptyState title="Select an employee" description="Choose an employee to see their monthly attendance." />
          ) : monthly.isLoading ? (
            <LoadingState />
          ) : monthly.error ? (
            <ErrorState error={monthly.error} onRetry={monthly.refetch} />
          ) : monthly.data ? (
            <MonthlyCalendar data={monthly.data} />
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}

const dayTone: Record<CalendarDayType, string> = {
  WORKING: 'bg-white',
  WEEKEND: 'bg-slate-50 text-slate-400',
  HOLIDAY: 'bg-brand-50 text-brand-600',
  PRE_JOINING: 'bg-slate-50 text-slate-300',
  FUTURE: 'bg-white text-slate-300',
};

const statusTone: Record<AttendanceStatus, string> = {
  PRESENT: 'bg-emerald-500',
  ABSENT: 'bg-red-500',
  HALF_DAY: 'bg-amber-500',
};

function MonthlyCalendar({ data }: { data: import('../../types').MonthlyAttendance }) {
  const first = data.days[0];
  const leadBlanks = first ? new Date(first.date + 'T00:00:00Z').getUTCDay() : 0;
  const s = data.summary;

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-4 text-sm">
        <span>Present: <b className="text-emerald-600">{s.present}</b></span>
        <span>Absent: <b className="text-red-600">{s.absent}</b></span>
        <span>Half-day: <b className="text-amber-600">{s.halfDay}</b></span>
        <span>Unmarked: <b className="text-slate-600">{s.unmarked}</b></span>
        <span>Working days: <b>{s.workingDays}</b></span>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="py-1">{d}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {Array.from({ length: leadBlanks }, (_, i) => <div key={`b${i}`} />)}
        {data.days.map((d) => (
          <div
            key={d.date}
            className={cn('relative flex h-14 flex-col rounded-md border border-slate-100 p-1.5 text-xs', dayTone[d.type])}
          >
            <span>{Number(d.date.slice(8, 10))}</span>
            {d.type === 'HOLIDAY' && <span className="mt-auto text-[10px]">Holiday</span>}
            {d.status && (
              <span className={cn('mt-auto inline-block h-2 w-2 rounded-full', statusTone[d.status])} title={d.status} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
