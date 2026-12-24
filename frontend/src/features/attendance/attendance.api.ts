import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiSend } from '../../lib/api';
import type { AttendanceDayRow, AttendanceStatus, MonthlyAttendance } from '../../types';

export function useAttendanceDay(date: string) {
  return useQuery({
    queryKey: ['attendance', 'day', date],
    queryFn: () => apiGet<{ date: string; rows: AttendanceDayRow[] }>('/attendance', { date }),
  });
}

export function useMonthlyAttendance(employeeId: string | undefined, year: number, month: number) {
  return useQuery({
    queryKey: ['attendance', 'monthly', employeeId, year, month],
    queryFn: () => apiGet<MonthlyAttendance>(`/attendance/${employeeId}/monthly`, { year, month }),
    enabled: Boolean(employeeId),
  });
}

export function useMarkAttendance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { employeeId: string; date: string; status: AttendanceStatus }) =>
      apiSend('put', `/attendance/${vars.employeeId}/${vars.date}`, { status: vars.status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
