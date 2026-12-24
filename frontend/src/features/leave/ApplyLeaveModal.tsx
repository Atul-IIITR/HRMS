import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CalendarCheck2 } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { useToast } from '../../components/ui/Toast';
import { previewLeave, useApplyLeave } from './leave.api';
import type { LeavePreview, LeaveType } from '../../types';

const schema = z.object({
  leaveType: z.enum(['CASUAL', 'SICK']),
  startDate: z.string().min(1, 'Start date is required.'),
  endDate: z.string().min(1, 'End date is required.'),
  reason: z.string().min(3, 'Please give a short reason.').max(500),
});
type FormValues = z.infer<typeof schema>;

export function ApplyLeaveModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const apply = useApplyLeave();
  const [preview, setPreview] = useState<LeavePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const { register, handleSubmit, watch, reset, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { leaveType: 'CASUAL', startDate: '', endDate: '', reason: '' },
  });

  const leaveType = watch('leaveType');
  const startDate = watch('startDate');
  const endDate = watch('endDate');

  // Live working-day + balance preview whenever a valid range is selected.
  useEffect(() => {
    if (!startDate || !endDate) {
      setPreview(null);
      return;
    }
    let active = true;
    setPreviewError(null);
    previewLeave({ leaveType: leaveType as LeaveType, startDate, endDate })
      .then((p) => active && setPreview(p))
      .catch((err) => {
        if (active) {
          setPreview(null);
          setPreviewError(err?.message ?? 'Unable to preview this range.');
        }
      });
    return () => {
      active = false;
    };
  }, [leaveType, startDate, endDate]);

  const close = () => {
    reset();
    setPreview(null);
    setPreviewError(null);
    onClose();
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      await apply.mutateAsync(values);
      toast.success('Leave request submitted.');
      close();
    } catch (err) {
      toast.error(err);
    }
  });

  return (
    <Modal
      open={open}
      onClose={close}
      title="Apply for leave"
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button onClick={onSubmit} loading={apply.isPending} disabled={preview?.workingDaysZero}>
            Submit request
          </Button>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Leave type" error={formState.errors.leaveType?.message}>
          <Select {...register('leaveType')}>
            <option value="CASUAL">Casual leave</option>
            <option value="SICK">Sick leave</option>
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start date" error={formState.errors.startDate?.message}>
            <Input type="date" {...register('startDate')} />
          </Field>
          <Field label="End date" error={formState.errors.endDate?.message}>
            <Input type="date" {...register('endDate')} />
          </Field>
        </div>
        <Field label="Reason" error={formState.errors.reason?.message}>
          <Textarea placeholder="Reason for your leave" {...register('reason')} />
        </Field>

        {previewError && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">{previewError}</p>}

        {preview && !previewError && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
            <div className="flex items-center gap-2 text-slate-700">
              <CalendarCheck2 className="h-4 w-4 text-brand-600" />
              <span className="font-medium">{preview.totalDays}</span> working day(s) — weekends & holidays excluded.
            </div>
            {preview.workingDaysZero ? (
              <p className="mt-1 text-red-600">This range has no working days.</p>
            ) : (
              <p className="mt-1 text-slate-500">
                {preview.balance.leaveType} balance: {preview.balance.available} available →{' '}
                <span className={preview.projectedAvailable < 0 ? 'text-red-600' : 'text-slate-700'}>
                  {preview.projectedAvailable}
                </span>{' '}
                after this request.
              </p>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}
