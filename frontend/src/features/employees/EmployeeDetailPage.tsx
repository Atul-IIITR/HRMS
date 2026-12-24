import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useEmployee, useEmployeeOptions, useAssignManager } from './employees.api';
import { useAuth } from '../auth/AuthContext';
import { Card, CardHeader, CardBody } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Field, Select } from '../../components/ui/Field';
import { RoleBadge, Badge } from '../../components/ui/Badge';
import { LoadingState, ErrorState } from '../../components/ui/Feedback';
import { useToast } from '../../components/ui/Toast';

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between py-2 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium text-slate-800">{value}</span>
    </div>
  );
}

export function EmployeeDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const { data, isLoading, error, refetch } = useEmployee(id);
  const options = useEmployeeOptions();
  const assign = useAssignManager();
  const [managerId, setManagerId] = useState<string>('');

  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;

  const e = data.employee;
  const isHr = user?.role === 'HR_ADMIN';
  const currentManager = managerId || e.managerId || '';

  const saveManager = async () => {
    try {
      await assign.mutateAsync({ id: e.id, managerId: currentManager || null });
      toast.success('Manager updated.');
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <div className="space-y-5">
      <Link to="/employees" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
        <ArrowLeft className="h-4 w-4" /> Back to employees
      </Link>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={e.fullName} subtitle={`${e.designation} · ${e.department}`} action={<RoleBadge role={e.role} />} />
          <CardBody>
            <Row label="Employee code" value={e.employeeCode} />
            <Row label="Email" value={e.email} />
            <Row label="Joining date" value={e.joiningDate.slice(0, 10)} />
            <Row label="Reporting manager" value={e.manager?.name ?? '—'} />
            <Row label="Status" value={<Badge tone={e.isActive ? 'green' : 'gray'}>{e.isActive ? 'Active' : 'Inactive'}</Badge>} />
            <div className="mt-3">
              <Link to="/attendance" className="text-sm font-medium text-brand-600 hover:underline">
                View attendance →
              </Link>
            </div>
          </CardBody>
        </Card>

        {isHr && (
          <Card>
            <CardHeader title="Assign manager" subtitle="Change this employee’s reporting manager" />
            <CardBody className="space-y-3">
              <Field label="Manager">
                <Select value={currentManager} onChange={(ev) => setManagerId(ev.target.value)}>
                  <option value="">— None —</option>
                  {options.data?.managers
                    .filter((m) => m.id !== e.id)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.employeeCode})
                      </option>
                    ))}
                </Select>
              </Field>
              <Button onClick={saveManager} loading={assign.isPending} className="w-full">
                Save manager
              </Button>
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}
