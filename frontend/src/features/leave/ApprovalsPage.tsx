import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { useLeaveList, useReviewLeave } from './leave.api';
import { Card, CardHeader, CardBody } from '../../components/ui/Card';
import { Table, THead, TBody, Th, Td } from '../../components/ui/Table';
import { Button } from '../../components/ui/Button';
import { LeaveStatusBadge } from '../../components/ui/Badge';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { Field, Textarea } from '../../components/ui/Field';
import { useToast } from '../../components/ui/Toast';
import type { LeaveRequest } from '../../types';

type Action = 'approve' | 'reject';

export function ApprovalsPage() {
  const toast = useToast();
  const [statusFilter, setStatusFilter] = useState<string>('PENDING');
  const list = useLeaveList({ view: 'approvals', status: statusFilter || undefined });
  const { approve, reject } = useReviewLeave();
  const [dialog, setDialog] = useState<{ leave: LeaveRequest; action: Action } | null>(null);
  const [remarks, setRemarks] = useState('');

  const submit = async () => {
    if (!dialog) return;
    const mutation = dialog.action === 'approve' ? approve : reject;
    try {
      await mutation.mutateAsync({ id: dialog.leave.id, remarks: remarks || undefined });
      toast.success(`Leave ${dialog.action === 'approve' ? 'approved' : 'rejected'}.`);
      setDialog(null);
      setRemarks('');
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-800">Leave approvals</h2>
        <div className="flex gap-1 rounded-lg border border-slate-200 bg-white p-1 text-sm">
          {['PENDING', 'APPROVED', 'REJECTED', ''].map((s) => (
            <button
              key={s || 'all'}
              onClick={() => setStatusFilter(s)}
              className={`rounded px-3 py-1 ${statusFilter === s ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {s || 'All'}
            </button>
          ))}
        </div>
      </div>

      <Card>
        <CardHeader title="Team leave requests" subtitle="Requests from your direct reports" />
        <CardBody className="p-0">
          {list.isLoading ? (
            <LoadingState />
          ) : list.error ? (
            <ErrorState error={list.error} onRetry={list.refetch} />
          ) : !list.data?.data.leave.length ? (
            <EmptyState title="Nothing here" description="No leave requests match this filter." />
          ) : (
            <Table>
              <THead>
                <tr>
                  <Th>Employee</Th>
                  <Th>Type</Th>
                  <Th>Dates</Th>
                  <Th>Days</Th>
                  <Th>Reason</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </THead>
              <TBody>
                {list.data.data.leave.map((l) => (
                  <tr key={l.id}>
                    <Td className="font-medium">{l.employee?.name ?? '—'}</Td>
                    <Td>{l.leaveType}</Td>
                    <Td>
                      {l.startDate} → {l.endDate}
                    </Td>
                    <Td>{l.totalDays}</Td>
                    <Td className="max-w-[180px] truncate">{l.reason}</Td>
                    <Td>
                      <LeaveStatusBadge status={l.status} />
                    </Td>
                    <Td>
                      {l.status === 'PENDING' && (
                        <div className="flex gap-2">
                          <Button variant="success" size="sm" onClick={() => setDialog({ leave: l, action: 'approve' })}>
                            <Check className="h-3.5 w-3.5" /> Approve
                          </Button>
                          <Button variant="danger" size="sm" onClick={() => setDialog({ leave: l, action: 'reject' })}>
                            <X className="h-3.5 w-3.5" /> Reject
                          </Button>
                        </div>
                      )}
                    </Td>
                  </tr>
                ))}
              </TBody>
            </Table>
          )}
        </CardBody>
      </Card>

      <Modal
        open={!!dialog}
        onClose={() => setDialog(null)}
        title={dialog?.action === 'approve' ? 'Approve leave' : 'Reject leave'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              variant={dialog?.action === 'approve' ? 'success' : 'danger'}
              loading={approve.isPending || reject.isPending}
              onClick={submit}
            >
              {dialog?.action === 'approve' ? 'Approve' : 'Reject'}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">
          {dialog?.leave.employee?.name} · {dialog?.leave.leaveType} · {dialog?.leave.totalDays} day(s)
        </p>
        <Field label="Remarks (optional)">
          <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Add a note…" />
        </Field>
      </Modal>
    </div>
  );
}
