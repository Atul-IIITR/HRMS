import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { clearDb, closeTestDb, connectTestDb, createEmployee, loginAgent } from './helpers';

beforeAll(connectTestDb);
afterAll(closeTestDb);
beforeEach(clearDb);

async function setup() {
  const hr = await createEmployee({ email: 'hr@lc.local', role: 'HR_ADMIN' });
  await createEmployee({ email: 'emp@lc.local', managerId: hr._id, joiningDate: '2022-01-01' });
  const { agent: emp } = await loginAgent('emp@lc.local');
  const { agent: hrAgent } = await loginAgent('hr@lc.local');
  return { emp, hrAgent };
}

async function casualAvailable(agent: Awaited<ReturnType<typeof setup>>['emp']) {
  const res = await agent.get('/api/v1/leave/balance');
  return res.body.data.balances.find((b: { leaveType: string }) => b.leaveType === 'CASUAL').available;
}

describe('Leave lifecycle balance effects', () => {
  it('pending reserves, rejection restores balance', async () => {
    const { emp, hrAgent } = await setup();
    const before = await casualAvailable(emp);

    const apply = await emp
      .post('/api/v1/leave')
      .send({ leaveType: 'CASUAL', startDate: '2026-02-10', endDate: '2026-02-11', reason: 'personal' });
    expect(apply.status).toBe(201);
    expect(await casualAvailable(emp)).toBe(before - 2);

    const reject = await hrAgent.put(`/api/v1/leave/${apply.body.data.leave.id}/reject`).send({ remarks: 'no' });
    expect(reject.status).toBe(200);
    expect(await casualAvailable(emp)).toBe(before);
  });

  it('approval converts reserved to used without double deduction', async () => {
    const { emp, hrAgent } = await setup();
    const before = await casualAvailable(emp);

    const apply = await emp
      .post('/api/v1/leave')
      .send({ leaveType: 'CASUAL', startDate: '2026-02-10', endDate: '2026-02-11', reason: 'personal' });
    await hrAgent.put(`/api/v1/leave/${apply.body.data.leave.id}/approve`).send({});

    // available dropped by exactly 2 (not 4).
    expect(await casualAvailable(emp)).toBe(before - 2);
  });

  it('owner cancellation of a pending request restores balance', async () => {
    const { emp } = await setup();
    const before = await casualAvailable(emp);

    const apply = await emp
      .post('/api/v1/leave')
      .send({ leaveType: 'CASUAL', startDate: '2026-02-10', endDate: '2026-02-11', reason: 'personal' });
    const cancel = await emp.put(`/api/v1/leave/${apply.body.data.leave.id}/cancel`).send({});
    expect(cancel.status).toBe(200);
    expect(await casualAvailable(emp)).toBe(before);
  });

  it('a rejected request does not block a new overlapping request', async () => {
    const { emp, hrAgent } = await setup();
    const payload = { leaveType: 'CASUAL', startDate: '2026-02-10', endDate: '2026-02-11', reason: 'personal' };

    const first = await emp.post('/api/v1/leave').send(payload);
    await hrAgent.put(`/api/v1/leave/${first.body.data.leave.id}/reject`).send({});

    const second = await emp.post('/api/v1/leave').send(payload);
    expect(second.status).toBe(201);
  });

  it('rejects a zero-working-day (weekend-only) request', async () => {
    const { emp } = await setup();
    const res = await emp
      .post('/api/v1/leave')
      .send({ leaveType: 'CASUAL', startDate: '2026-02-07', endDate: '2026-02-08', reason: 'personal' }); // Sat–Sun
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('ZERO_WORKING_DAYS');
  });
});
