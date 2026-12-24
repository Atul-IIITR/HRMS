import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiGetWithMeta, apiSend } from '../../lib/api';
import type { LeaveBalance, LeavePreview, LeaveRequest, LeaveType, Pagination } from '../../types';

export function useLeaveBalance(year?: number) {
  return useQuery({
    queryKey: ['leave', 'balance', year ?? 'current'],
    queryFn: () => apiGet<LeaveBalance>('/leave/balance', year ? { year } : undefined),
  });
}

interface LeaveListParams {
  view: 'mine' | 'approvals';
  status?: string;
  page?: number;
}

export function useLeaveList(params: LeaveListParams) {
  return useQuery({
    queryKey: ['leave', 'list', params],
    queryFn: () =>
      apiGetWithMeta<{ leave: LeaveRequest[] }>('/leave', {
        view: params.view,
        status: params.status,
        page: params.page ?? 1,
        limit: 20,
      }),
  });
}

export type { Pagination };

export function useApplyLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { leaveType: LeaveType; startDate: string; endDate: string; reason: string }) =>
      apiSend<{ leave: LeaveRequest }>('post', '/leave', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leave'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function previewLeave(body: { leaveType: LeaveType; startDate: string; endDate: string }) {
  return apiSend<LeavePreview>('post', '/leave/preview', body);
}

export function useReviewLeave() {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['leave'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const approve = useMutation({
    mutationFn: (vars: { id: string; remarks?: string }) =>
      apiSend('put', `/leave/${vars.id}/approve`, { remarks: vars.remarks }),
    onSuccess: invalidate,
  });
  const reject = useMutation({
    mutationFn: (vars: { id: string; remarks?: string }) =>
      apiSend('put', `/leave/${vars.id}/reject`, { remarks: vars.remarks }),
    onSuccess: invalidate,
  });
  const cancel = useMutation({
    mutationFn: (vars: { id: string }) => apiSend('put', `/leave/${vars.id}/cancel`, {}),
    onSuccess: invalidate,
  });
  return { approve, reject, cancel };
}
