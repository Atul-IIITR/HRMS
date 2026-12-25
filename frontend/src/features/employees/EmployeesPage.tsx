import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Eye } from 'lucide-react';
import { useEmployees, useEmployeeOptions, useSetStatus } from './employees.api';
import { EmployeeFormModal } from './EmployeeFormModal';
import { useDebounce } from '../../hooks/useDebounce';
import { useAuth } from '../auth/AuthContext';
import { Card, CardBody } from '../../components/ui/Card';
import { Table, THead, TBody, Th, Td } from '../../components/ui/Table';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Field';
import { Badge, RoleBadge } from '../../components/ui/Badge';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/Feedback';
import { ConfirmDialog } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { ROLE_OPTIONS } from '../../constants/roles';
import type { Employee } from '../../types';

export function EmployeesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isHr = user?.role === 'HR_ADMIN';
  const options = useEmployeeOptions();
  const setStatus = useSetStatus();

  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [role, setRole] = useState('');
  const [isActive, setIsActive] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [statusTarget, setStatusTarget] = useState<Employee | null>(null);

  const debouncedSearch = useDebounce(search);
  const list = useEmployees({ search: debouncedSearch, department, role, isActive, page });

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (e: Employee) => {
    setEditing(e);
    setFormOpen(true);
  };

  const confirmStatus = async () => {
    if (!statusTarget) return;
    try {
      await setStatus.mutateAsync({ id: statusTarget.id, isActive: !statusTarget.isActive });
      toast.success(statusTarget.isActive ? 'Employee deactivated.' : 'Employee reactivated.');
      setStatusTarget(null);
    } catch (err) {
      toast.error(err);
    }
  };

  const meta = list.data?.meta;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-800">
          {isHr ? 'Employees' : 'My team'}
        </h2>
        {isHr && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add employee
          </Button>
        )}
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              className="pl-9"
              placeholder="Search by name, email or code…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select value={department} onChange={(e) => { setDepartment(e.target.value); setPage(1); }} className="w-auto">
            <option value="">All departments</option>
            {options.data?.departments.map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
          {isHr && (
            <Select value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} className="w-auto">
              <option value="">All roles</option>
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          )}
          <Select value={isActive} onChange={(e) => { setIsActive(e.target.value); setPage(1); }} className="w-auto">
            <option value="">All statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </Select>
        </div>

        <CardBody className="p-0">
          {list.isLoading ? (
            <LoadingState />
          ) : list.error ? (
            <ErrorState error={list.error} onRetry={list.refetch} />
          ) : !list.data?.data.employees.length ? (
            <EmptyState title="No employees found" description="Try adjusting your search or filters." />
          ) : (
            <Table>
              <THead>
                <tr>
                  <Th>Employee</Th>
                  <Th>Code</Th>
                  <Th>Department</Th>
                  <Th>Role</Th>
                  <Th>Manager</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </THead>
              <TBody>
                {list.data.data.employees.map((e) => (
                  <tr key={e.id}>
                    <Td>
                      <div className="font-medium text-slate-800">{e.fullName}</div>
                      <div className="text-xs text-slate-500">{e.email}</div>
                    </Td>
                    <Td>{e.employeeCode}</Td>
                    <Td>{e.department}</Td>
                    <Td><RoleBadge role={e.role} /></Td>
                    <Td>{e.manager?.name ?? '—'}</Td>
                    <Td>
                      <Badge tone={e.isActive ? 'green' : 'gray'}>{e.isActive ? 'Active' : 'Inactive'}</Badge>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1">
                        <Link to={`/employees/${e.id}`}>
                          <Button variant="ghost" size="sm"><Eye className="h-4 w-4" /></Button>
                        </Link>
                        {isHr && (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => openEdit(e)}>Edit</Button>
                            <Button variant="ghost" size="sm" onClick={() => setStatusTarget(e)}>
                              {e.isActive ? 'Deactivate' : 'Activate'}
                            </Button>
                          </>
                        )}
                      </div>
                    </Td>
                  </tr>
                ))}
              </TBody>
            </Table>
          )}
        </CardBody>

        {meta && meta.pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
            <span>
              Page {meta.page} of {meta.pages} · {meta.total} total
            </span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button variant="secondary" size="sm" disabled={page >= meta.pages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      <EmployeeFormModal open={formOpen} onClose={() => setFormOpen(false)} employee={editing} />
      <ConfirmDialog
        open={!!statusTarget}
        onClose={() => setStatusTarget(null)}
        onConfirm={confirmStatus}
        title={statusTarget?.isActive ? 'Deactivate employee' : 'Reactivate employee'}
        message={
          statusTarget?.isActive
            ? `${statusTarget?.fullName} will no longer be able to log in. Their attendance and leave history are preserved.`
            : `${statusTarget?.fullName} will be able to log in again.`
        }
        confirmLabel={statusTarget?.isActive ? 'Deactivate' : 'Reactivate'}
        danger={statusTarget?.isActive}
        loading={setStatus.isPending}
      />
    </div>
  );
}
