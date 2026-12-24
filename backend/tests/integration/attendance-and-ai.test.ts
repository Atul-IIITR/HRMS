import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { clearDb, closeTestDb, connectTestDb, createEmployee, loginAgent } from './helpers';
import { Attendance } from '../../src/modules/attendance/attendance.model';

beforeAll(connectTestDb);
afterAll(closeTestDb);
beforeEach(clearDb);

describe('Attendance integrity', () => {
  it('prevents duplicate attendance (upsert keeps one record per employee/date)', async () => {
    const hr = await createEmployee({ email: 'hr@att.local', role: 'HR_ADMIN' });
    const emp = await createEmployee({ email: 'w@att.local', managerId: hr._id, joiningDate: '2022-01-01' });
    const { agent } = await loginAgent('hr@att.local');

    const first = await agent.put(`/api/v1/attendance/${emp._id}/2026-02-10`).send({ status: 'PRESENT' });
    expect(first.status).toBe(200);
    const second = await agent.put(`/api/v1/attendance/${emp._id}/2026-02-10`).send({ status: 'HALF_DAY' });
    expect(second.status).toBe(200);

    const count = await Attendance.countDocuments({ employeeId: emp._id, date: new Date('2026-02-10') });
    expect(count).toBe(1);
    expect(second.body.data.attendance.status).toBe('HALF_DAY'); // updated, not duplicated
  });

  it('forbids an employee from marking attendance (HR only)', async () => {
    const emp = await createEmployee({ email: 'e@att.local' });
    const { agent } = await loginAgent('e@att.local');
    const res = await agent.put(`/api/v1/attendance/${emp._id}/2026-02-10`).send({ status: 'PRESENT' });
    expect(res.status).toBe(403);
  });
});

describe('AI disabled by default (no API key)', () => {
  it('reports AI as disabled', async () => {
    await createEmployee({ email: 'hr@ai.local', role: 'HR_ADMIN' });
    const { agent } = await loginAgent('hr@ai.local');
    const res = await agent.get('/api/v1/ai/status');
    expect(res.status).toBe(200);
    expect(res.body.data.enabled).toBe(false);
  });

  it('returns 503 for the policy assistant when AI is not configured', async () => {
    await createEmployee({ email: 'hr2@ai.local', role: 'HR_ADMIN' });
    const { agent } = await loginAgent('hr2@ai.local');
    const res = await agent.post('/api/v1/ai/policy/ask').send({ question: 'What is the casual leave policy?' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_DISABLED');
  });

  it('restricts resume screening to HR admins', async () => {
    await createEmployee({ email: 'emp@ai.local', role: 'EMPLOYEE' });
    const { agent } = await loginAgent('emp@ai.local');
    const res = await agent.get('/api/v1/ai/screening/candidates');
    expect(res.status).toBe(403);
  });
});
