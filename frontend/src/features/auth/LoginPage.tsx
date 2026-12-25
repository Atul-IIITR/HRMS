import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Navigate, useNavigate } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { useAuth } from './AuthContext';
import { Button } from '../../components/ui/Button';
import { Field, Input, PasswordInput, Select } from '../../components/ui/Field';
import { ROLE_LABELS } from '../../constants/roles';
import type { Role } from '../../types';
import type { ApiErrorShape } from '../../lib/api';

const schema = z.object({
  email: z.string().email('Enter a valid email.'),
  password: z.string().min(1, 'Password is required.'),
});
type FormValues = z.infer<typeof schema>;

const DEMO_PASSWORD = 'Password123!';
const DEMO: { role: Role; email: string }[] = [
  { role: 'HR_ADMIN', email: 'hr@northwind.test' },
  { role: 'MANAGER', email: 'manager@northwind.test' },
  { role: 'EMPLOYEE', email: 'employee@northwind.test' },
];

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const { register, handleSubmit, setValue, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  if (user) return <Navigate to="/" replace />;

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await login(values.email, values.password);
      navigate('/', { replace: true });
    } catch (err) {
      setServerError((err as ApiErrorShape)?.message ?? 'Login failed.');
    }
  });

  const quickFill = (email: string) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', DEMO_PASSWORD, { shouldValidate: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-brand-900 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-lg shadow-brand-900/50">
            <Building2 className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">Northwind HRMS</h1>
          <p className="text-sm text-slate-400">Sign in to your account</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl shadow-slate-950/30">
          <form onSubmit={onSubmit} className="space-y-4">
            <Field label="Email" error={formState.errors.email?.message}>
              <Input type="email" placeholder="you@northwind.test" autoComplete="username" {...register('email')} />
            </Field>
            <Field label="Password" error={formState.errors.password?.message}>
              <PasswordInput placeholder="••••••••" autoComplete="current-password" {...register('password')} />
            </Field>
            {serverError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{serverError}</p>}
            <Button type="submit" className="w-full" loading={formState.isSubmitting}>
              Sign in
            </Button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <Field label="Quick demo login">
              <Select
                defaultValue=""
                onChange={(e) => {
                  const d = DEMO.find((x) => x.role === e.target.value);
                  if (d) quickFill(d.email);
                }}
              >
                <option value="" disabled>
                  Select a role to prefill…
                </option>
                {DEMO.map((d) => (
                  <option key={d.role} value={d.role}>
                    {ROLE_LABELS[d.role]} — {d.email}
                  </option>
                ))}
              </Select>
            </Field>
            <p className="mt-1.5 text-center text-xs text-slate-400">
              Prefills demo credentials; sign-in still verifies the email and password against the database.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
