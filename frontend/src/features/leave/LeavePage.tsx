import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useLeaveBalance, useLeaveList, useReviewLeave } from './leave.api';
import { ApplyLeaveModal } from './ApplyLeaveModal';
import { Button } from '../../components/ui/Button';
import { StatTile, Card, CardHeader, CardBody } from '../../components/ui/Card';
import { Table, THead, TBody, Th, Td } from '../../components/ui/Table';
import { LeaveStatusBadge } from '../../components/ui/Badge';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/Feedback';
import { ConfirmDialog } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import type { LeaveRequest } from '../../types';

export function LeavePage() {
  const toast = useToast();
  const balance = useLeaveBalance();
  const list = useLeaveList({ view: 'mine' });
  const { cancel } = useReviewLeave();
  const [applyOpen, setApplyOpen] = useState(false);
  const [toCancel, setToCancel] = useState<LeaveRequest | null>(null);

  const onCancel = async () => {
    if (!toCancel) return;
    try {
      await cancel.mutateAsync({ id: toCancel.id });
      toast.success('Leave request cancelled.');
      setToCancel(null);
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-800">My leave</h2>
        <Button onClick={() => setApplyOpen(true)}>
          <Plus className="h-4 w-4" /> Apply for leave
        </Button>
      </div>

      {balance.isLoading ? (
        <LoadingState />
      ) : balance.data ? (
        <div className="grid grid-cols-2 gap-4">
          {balance.data.balances.map((b) => (
            <StatTile
              key={b.leaveType}
              label={`${b.leaveType} available`}
              value={b.available}
              hint={`Entitlement ${b.entitlement} · used ${b.used} · pending ${b.reserved} (${balance.data.year})`}
            />
          ))}
        </div>
      ) : null}

      <Card>
        <CardHeader title="Request history" subtitle="Your casual and sick leave requests" />
        <CardBody className="p-0">
          {list.isLoading ? (
            <LoadingState />
          ) : list.error ? (
            <ErrorState error={list.error} onRetry={list.refetch} />
          ) : !list.data?.data.leave.length ? (
            <EmptyState title="No leave requests yet" description="Apply for leave to see it here." />
          ) : (
            <Table>
              <THead>
                <tr>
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
                    <Td className="font-medium">{l.leaveType}</Td>
                    <Td>
                      {l.startDate} → {l.endDate}
                    </Td>
                    <Td>{l.totalDays}</Td>
                    <Td className="max-w-[200px] truncate" >{l.reason}</Td>
                    <Td>
                      <LeaveStatusBadge status={l.status} />
                    </Td>
                    <Td>
                      {(l.status === 'PENDING' || l.status === 'APPROVED') && (
                        <Button variant="ghost" size="sm" onClick={() => setToCancel(l)}>
                          Cancel
                        </Button>
                      )}
                    </Td>
                  </tr>
                ))}
              </TBody>
            </Table>
          )}
        </CardBody>
      </Card>

      <ApplyLeaveModal open={applyOpen} onClose={() => setApplyOpen(false)} />
      <ConfirmDialog
        open={!!toCancel}
        onClose={() => setToCancel(null)}
        onConfirm={onCancel}
        title="Cancel leave request"
        message={`Cancel your ${toCancel?.leaveType.toLowerCase()} leave (${toCancel?.startDate} → ${toCancel?.endDate})? The reserved days will be returned.`}
        confirmLabel="Cancel request"
        danger
        loading={cancel.isPending}
      />
    </div>
  );
}
