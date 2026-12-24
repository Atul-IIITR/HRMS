import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiGetWithMeta, apiSend } from '../../lib/api';
import type { Employee, EmployeeOptions } from '../../types';

export interface EmployeeFilters {
  search?: string;
  department?: string;
  role?: string;
  isActive?: string;
  page?: number;
}

export function useEmployees(filters: EmployeeFilters) {
  return useQuery({
    queryKey: ['employees', filters],
    queryFn: () =>
      apiGetWithMeta<{ employees: Employee[] }>('/employees', {
        search: filters.search || undefined,
        department: filters.department || undefined,
        role: filters.role || undefined,
        isActive: filters.isActive || undefined,
        page: filters.page ?? 1,
        limit: 10,
      }),
  });
}

export function useEmployeeOptions() {
  return useQuery({
    queryKey: ['employees', 'options'],
    queryFn: () => apiGet<EmployeeOptions>('/employees/meta/options'),
    staleTime: 5 * 60_000,
  });
}

export function useEmployee(id?: string) {
  return useQuery({
    queryKey: ['employees', 'detail', id],
    queryFn: () => apiGet<{ employee: Employee }>(`/employees/${id}`),
    enabled: Boolean(id),
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['employees'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}

export function useCreateEmployee() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => apiSend<{ employee: Employee }>('post', '/employees', body),
    onSuccess: invalidate,
  });
}

export function useUpdateEmployee(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => apiSend<{ employee: Employee }>('put', `/employees/${id}`, body),
    onSuccess: invalidate,
  });
}

export function useAssignManager() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (vars: { id: string; managerId: string | null }) =>
      apiSend<{ employee: Employee }>('put', `/employees/${vars.id}/manager`, { managerId: vars.managerId }),
    onSuccess: invalidate,
  });
}

export function useSetStatus() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (vars: { id: string; isActive: boolean }) =>
      apiSend<{ employee: Employee }>('put', `/employees/${vars.id}/status`, { isActive: vars.isActive }),
    onSuccess: invalidate,
  });
}
