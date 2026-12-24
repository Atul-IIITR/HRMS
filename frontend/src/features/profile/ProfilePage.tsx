import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiSend } from '../../lib/api';
import { Card, CardHeader, CardBody } from '../../components/ui/Card';
import { Field, Input } from '../../components/ui/Field';
import { Button } from '../../components/ui/Button';
import { RoleBadge } from '../../components/ui/Badge';
import { LoadingState, ErrorState } from '../../components/ui/Feedback';
import { useToast } from '../../components/ui/Toast';
import type { Employee } from '../../types';

const schema = z.object({
  firstName: z.string().min(1, 'Required'),
  lastName: z.string().min(1, 'Required'),
});
type FormValues = z.infer<typeof schema>;

export function ProfilePage() {
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['profile'],
    queryFn: () => apiGet<{ employee: Employee }>('/profile'),
  });

  const update = useMutation({
    mutationFn: (body: FormValues) => apiSend<{ employee: Employee }>('put', '/profile', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profile'] });
      qc.invalidateQueries({ queryKey: ['me'] });
    },
  });

  const { register, handleSubmit, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: data ? { firstName: data.employee.firstName, lastName: data.employee.lastName } : undefined,
  });

  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;

  const e = data.employee;
  const onSubmit = handleSubmit(async (values) => {
    try {
      await update.mutateAsync(values);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err);
    }
  });

  return (
    <div className="max-w-2xl space-y-5">
      <h2 className="text-lg font-semibold text-slate-800">My profile</h2>

      <Card>
        <CardHeader title="Personal details" subtitle="You can update your name here" action={<RoleBadge role={e.role} />} />
        <CardBody>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="First name" error={formState.errors.firstName?.message}>
                <Input {...register('firstName')} />
              </Field>
              <Field label="Last name" error={formState.errors.lastName?.message}>
                <Input {...register('lastName')} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Field label="Email">
                <Input value={e.email} disabled />
              </Field>
              <Field label="Employee code">
                <Input value={e.employeeCode} disabled />
              </Field>
              <Field label="Department">
                <Input value={e.department} disabled />
              </Field>
              <Field label="Designation">
                <Input value={e.designation} disabled />
              </Field>
              <Field label="Joining date">
                <Input value={e.joiningDate.slice(0, 10)} disabled />
              </Field>
              <Field label="Manager">
                <Input value={e.manager?.name ?? '—'} disabled />
              </Field>
            </div>
            <p className="text-xs text-slate-400">
              Role, manager, department and employment status can only be changed by HR.
            </p>
            <Button type="submit" loading={update.isPending}>
              Save changes
            </Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
