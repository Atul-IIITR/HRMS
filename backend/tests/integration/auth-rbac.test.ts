import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  app,
  clearDb,
  closeTestDb,
  connectTestDb,
  createEmployee,
  loginAgent,
  DEV_PASSWORD,
} from './helpers';
import request from 'supertest';
import { Employee } from '../../src/modules/employees/employee.model';
import { ROLES } from '../../src/constants/roles';

beforeAll(connectTestDb);
afterAll(closeTestDb);
beforeEach(clearDb);

describe('Authentication & authorization (server-enforced)', () => {
  it('rejects login for a deactivated employee', async () => {
    await createEmployee({ email: 'inactive@test.local', isActive: false });
    const { res } = await loginAgent('inactive@test.local');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_DEACTIVATED');
  });

  it('denies an existing session once the account is deactivated mid-session', async () => {
    const emp = await createEmployee({ email: 'session@test.local' });
    const { agent, res } = await loginAgent('session@test.local');
    expect(res.status).toBe(200);

    // HR deactivates the account after login.
    await Employee.updateOne({ _id: emp._id }, { $set: { isActive: false } });

    const me = await agent.get('/api/v1/auth/me');
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe('ACCOUNT_DEACTIVATED');
  });

  it('prevents an employee from reading another employee’s record (IDOR)', async () => {
    const other = await createEmployee({ email: 'other@test.local' });
    await createEmployee({ email: 'me@test.local' });
    const { agent } = await loginAgent('me@test.local');

    const res = await agent.get(`/api/v1/employees/${other._id}`);
    expect(res.status).toBe(403);
  });

  it('prevents an employee from changing their own role (no admin endpoint access)', async () => {
    const emp = await createEmployee({ email: 'emp@test.local', role: ROLES.EMPLOYEE });
    const { agent } = await loginAgent('emp@test.local');

    // Admin update endpoint is HR-only.
    const res = await agent.put(`/api/v1/employees/${emp._id}`).send({
      firstName: 'Emp',
      lastName: 'User',
      email: 'emp@test.local',
      role: ROLES.HR_ADMIN,
      department: 'Engineering',
      designation: 'Engineer',
      joiningDate: '2022-01-01',
    });
    expect(res.status).toBe(403);

    // The self-service profile endpoint ignores role entirely (mass-assignment safe).
    const profile = await agent.put('/api/v1/profile').send({ firstName: 'Emp', lastName: 'User', role: ROLES.HR_ADMIN });
    expect(profile.status).toBe(200);
    const fresh = await Employee.findById(emp._id).lean();
    expect(fresh?.role).toBe(ROLES.EMPLOYEE);
  });

  it('stops a manager from approving another team’s leave', async () => {
    const hr = await createEmployee({ email: 'hr@test.local', role: ROLES.HR_ADMIN });
    const managerA = await createEmployee({ email: 'mgrA@test.local', role: ROLES.MANAGER, managerId: hr._id });
    const managerB = await createEmployee({ email: 'mgrB@test.local', role: ROLES.MANAGER, managerId: hr._id });
    const reportOfA = await createEmployee({ email: 'repA@test.local', managerId: managerA._id });

    // report of A applies for leave
    const { agent: repAgent } = await loginAgent('repA@test.local');
    const apply = await repAgent
      .post('/api/v1/leave')
      .send({ leaveType: 'SICK', startDate: '2026-02-03', endDate: '2026-02-03', reason: 'flu' });
    expect(apply.status).toBe(201);
    const leaveId = apply.body.data.leave.id;

    // Manager B (different team) tries to approve -> 403
    const { agent: mgrBAgent } = await loginAgent('mgrB@test.local');
    const res = await mgrBAgent.put(`/api/v1/leave/${leaveId}/approve`).send({});
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NOT_YOUR_REPORT');

    void reportOfA;
    void managerB;
  });

  it('stops a manager from approving their own leave', async () => {
    const hr = await createEmployee({ email: 'hr2@test.local', role: ROLES.HR_ADMIN });
    const manager = await createEmployee({ email: 'mgr@test.local', role: ROLES.MANAGER, managerId: hr._id });

    const { agent } = await loginAgent('mgr@test.local');
    const apply = await agent
      .post('/api/v1/leave')
      .send({ leaveType: 'SICK', startDate: '2026-02-03', endDate: '2026-02-03', reason: 'rest' });
    expect(apply.status).toBe(201);
    const leaveId = apply.body.data.leave.id;

    const res = await agent.put(`/api/v1/leave/${leaveId}/approve`).send({});
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('SELF_REVIEW');

    void manager;
  });

  it('rejects unauthenticated access to protected routes', async () => {
    const res = await request(app).get('/api/v1/dashboard');
    expect(res.status).toBe(401);
  });

  it('does not leak whether an email exists (generic invalid-credentials)', async () => {
    await createEmployee({ email: 'real@test.local' });
    const wrongPw = await loginAgent('real@test.local', 'nope');
    const noUser = await loginAgent('ghost@test.local', DEV_PASSWORD);
    expect(wrongPw.res.status).toBe(401);
    expect(noUser.res.status).toBe(401);
    expect(wrongPw.res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(noUser.res.body.error.code).toBe('INVALID_CREDENTIALS');
  });
});
