import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  clearDb,
  closeTestDb,
  connectTestDb,
  createEmployee,
  loginAgent,
} from './helpers';
import { LeaveRequest } from '../../src/modules/leave/leave.model';
import { LEAVE_STATUS } from '../../src/constants/leave-rules';

beforeAll(connectTestDb);
afterAll(closeTestDb);
beforeEach(clearDb);

/**
 * These tests exercise the transaction + employee-level write-conflict protection.
 * They require a replica set (your 27017 single-node RS, or the 27018 fallback). The critical property is that
 * concurrency can never corrupt balances or bypass the overlap rule.
 */
describe('Concurrent leave operations stay consistent', () => {
  it('cannot overdraw balance under concurrent applies for the same employee', async () => {
    // Joined 1 July 2026 -> sick entitlement = floor(8 * 6/12) = 4 (clock-independent).
    await createEmployee({ email: 'race@test.local', joiningDate: '2026-07-01' });
    const { agent } = await loginAgent('race@test.local');

    // Six distinct single working days -> no overlap between them; only balance limits them.
    const days = ['2026-07-01', '2026-07-02', '2026-07-03', '2026-07-06', '2026-07-07', '2026-07-08'];
    const results = await Promise.all(
      days.map((day) =>
        agent.post('/api/v1/leave').send({ leaveType: 'SICK', startDate: day, endDate: day, reason: 'personal' }),
      ),
    );

    const created = results.filter((r) => r.status === 201).length;
    expect(created).toBeGreaterThanOrEqual(1);
    expect(created).toBeLessThanOrEqual(4); // entitlement == 4, never more

    // DB invariant: total reserved+used days must not exceed entitlement.
    const docs = await LeaveRequest.find({ status: LEAVE_STATUS.PENDING }).lean();
    const reserved = docs.reduce((sum, d) => sum + d.totalDays, 0);
    expect(reserved).toBeLessThanOrEqual(4);

    const balance = await agent.get('/api/v1/leave/balance');
    const sick = balance.body.data.balances.find((b: { leaveType: string }) => b.leaveType === 'SICK');
    expect(sick.available).toBeGreaterThanOrEqual(0);
    expect(sick.reserved).toBe(reserved);
  });

  it('cannot both win when two identical overlapping requests race', async () => {
    await createEmployee({ email: 'overlap@test.local', joiningDate: '2022-01-01' });
    const { agent } = await loginAgent('overlap@test.local');

    const payload = { leaveType: 'CASUAL', startDate: '2026-02-10', endDate: '2026-02-12', reason: 'trip' };
    const [a, b] = await Promise.all([
      agent.post('/api/v1/leave').send(payload),
      agent.post('/api/v1/leave').send(payload),
    ]);

    const successes = [a, b].filter((r) => r.status === 201).length;
    expect(successes).toBe(1); // overlap rule holds under concurrency
    const count = await LeaveRequest.countDocuments({ status: LEAVE_STATUS.PENDING });
    expect(count).toBe(1);
  });

  it('keeps a single consistent outcome when approve and reject race', async () => {
    const hr = await createEmployee({ email: 'hrx@test.local', role: 'HR_ADMIN' });
    await createEmployee({ email: 'worker@test.local', managerId: hr._id, joiningDate: '2022-01-01' });

    const { agent: worker } = await loginAgent('worker@test.local');
    const apply = await worker
      .post('/api/v1/leave')
      .send({ leaveType: 'CASUAL', startDate: '2026-03-10', endDate: '2026-03-10', reason: 'personal' });
    const leaveId = apply.body.data.leave.id;

    const { agent: hrAgent } = await loginAgent('hrx@test.local');
    const [approve, reject] = await Promise.all([
      hrAgent.put(`/api/v1/leave/${leaveId}/approve`).send({}),
      hrAgent.put(`/api/v1/leave/${leaveId}/reject`).send({}),
    ]);

    const okCount = [approve, reject].filter((r) => r.status === 200).length;
    expect(okCount).toBe(1); // exactly one transition applies

    const doc = await LeaveRequest.findById(leaveId).lean();
    expect([LEAVE_STATUS.APPROVED, LEAVE_STATUS.REJECTED]).toContain(doc?.status);
  });
});
