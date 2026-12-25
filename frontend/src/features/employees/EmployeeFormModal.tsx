import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Field, Input, Select } from '../../components/ui/Field';
import { useToast } from '../../components/ui/Toast';
import { useCreateEmployee, useEmployeeOptions, useUpdateEmployee } from './employees.api';
import { ROLES, ROLE_OPTIONS } from '../../constants/roles';
import type { Employee } from '../../types';

const baseSchema = {
  firstName: z.string().min(1, 'Required'),
  lastName: z.string().min(1, 'Required'),
  email: z.string().email('Valid email required'),
  role: z.enum(ROLES),
  department: z.string().min(1, 'Required'),
  designation: z.string().min(1, 'Required'),
  joiningDate: z.string().min(1, 'Required'),
};

const createSchema = z.object({
  ...baseSchema,
  employeeCode: z.string().min(2, 'Min 2 chars'),
  password: z.string().min(8, 'Min 8 characters'),
  managerId: z.string().optional(),
});
const editSchema = z.object(baseSchema);

type CreateValues = z.infer<typeof createSchema>;

export function EmployeeFormModal({
  open,
  onClose,
  employee,
}: {
  open: boolean;
  onClose: () => void;
  employee?: Employee | null;
}) {
  const toast = useToast();
  const isEdit = Boolean(employee);
  const options = useEmployeeOptions();
  const create = useCreateEmployee();
  const update = useUpdateEmployee(employee?.id ?? '');

  const { register, handleSubmit, formState, reset } = useForm<CreateValues>({
    resolver: zodResolver(isEdit ? editSchema : createSchema) as never,
    values: employee
      ? {
          employeeCode: employee.employeeCode,
          firstName: employee.firstName,
          lastName: employee.lastName,
          email: employee.email,
          password: '',
          role: employee.role,
          department: employee.department,
          designation: employee.designation,
          joiningDate: employee.joiningDate.slice(0, 10),
          managerId: employee.managerId ?? '',
        }
      : undefined,
  });

  const close = () => {
    reset();
    onClose();
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (isEdit && employee) {
        await update.mutateAsync({
          firstName: values.firstName,
          lastName: values.lastName,
          email: values.email,
          role: values.role,
          department: values.department,
          designation: values.designation,
          joiningDate: values.joiningDate,
        });
        toast.success('Employee updated.');
      } else {
        await create.mutateAsync({
          employeeCode: values.employeeCode,
          firstName: values.firstName,
          lastName: values.lastName,
          email: values.email,
          password: values.password,
          role: values.role,
          department: values.department,
          designation: values.designation,
          joiningDate: values.joiningDate,
          managerId: values.managerId || null,
        });
        toast.success('Employee created.');
      }
      close();
    } catch (err) {
      toast.error(err);
    }
  });

  return (
    <Modal
      open={open}
      onClose={close}
      title={isEdit ? 'Edit employee' : 'Add employee'}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button onClick={onSubmit} loading={create.isPending || update.isPending}>
            {isEdit ? 'Save changes' : 'Create employee'}
          </Button>
        </>
      }
    >
      <form onSubmit={onSubmit} className="grid grid-cols-2 gap-3">
        {!isEdit && (
          <Field label="Employee code" error={formState.errors.employeeCode?.message}>
            <Input placeholder="EMP041" {...register('employeeCode')} />
          </Field>
        )}
        <Field label="Role" error={formState.errors.role?.message}>
          <Select {...register('role')}>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="First name" error={formState.errors.firstName?.message}>
          <Input {...register('firstName')} />
        </Field>
        <Field label="Last name" error={formState.errors.lastName?.message}>
          <Input {...register('lastName')} />
        </Field>
        <Field label="Email" error={formState.errors.email?.message}>
          <Input type="email" {...register('email')} />
        </Field>
        {!isEdit && (
          <Field label="Temporary password" error={formState.errors.password?.message}>
            <Input type="text" placeholder="Min 8 characters" {...register('password')} />
          </Field>
        )}
        <Field label="Department" error={formState.errors.department?.message}>
          <Input list="departments" {...register('department')} />
          <datalist id="departments">
            {options.data?.departments.map((d) => <option key={d} value={d} />)}
          </datalist>
        </Field>
        <Field label="Designation" error={formState.errors.designation?.message}>
          <Input list="designations" {...register('designation')} />
          <datalist id="designations">
            {options.data?.designations.map((d) => <option key={d} value={d} />)}
          </datalist>
        </Field>
        <Field label="Joining date" error={formState.errors.joiningDate?.message}>
          <Input type="date" {...register('joiningDate')} />
        </Field>
        {!isEdit && (
          <Field label="Manager (optional)">
            <Select {...register('managerId')}>
              <option value="">— None —</option>
              {options.data?.managers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.employeeCode})
                </option>
              ))}
            </Select>
          </Field>
        )}
      </form>
    </Modal>
  );
}
