import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../../src/app';
import { connectDatabase, disconnectDatabase, areTransactionsEnabled } from '../../src/config/database';
import { Employee } from '../../src/modules/employees/employee.model';
import { Holiday } from '../../src/modules/holidays/holiday.model';
import { LeaveRequest } from '../../src/modules/leave/leave.model';
import { Attendance } from '../../src/modules/attendance/attendance.model';
import { parseBusinessDate } from '../../src/utils/date';
import type { Role } from '../../src/constants/roles';

export const app: Express = createApp();
export const DEV_PASSWORD = 'Password123!';

export async function connectTestDb(): Promise<void> {
  await connectDatabase();
  await Promise.all([
    Employee.syncIndexes(),
    Holiday.syncIndexes(),
    LeaveRequest.syncIndexes(),
    Attendance.syncIndexes(),
  ]);
}

export async function closeTestDb(): Promise<void> {
  await disconnectDatabase();
}

export function transactionsReady(): boolean {
  return areTransactionsEnabled();
}

export async function clearDb(): Promise<void> {
  await Promise.all([
    Employee.deleteMany({}),
    Holiday.deleteMany({}),
    LeaveRequest.deleteMany({}),
    Attendance.deleteMany({}),
  ]);
}

let codeSeq = 0;

interface CreateEmployeeOpts {
  role?: Role;
  email?: string;
  firstName?: string;
  lastName?: string;
  department?: string;
  designation?: string;
  joiningDate?: string;
  managerId?: mongoose.Types.ObjectId | string | null;
  isActive?: boolean;
  password?: string;
}

export async function createEmployee(opts: CreateEmployeeOpts = {}) {
  codeSeq += 1;
  const passwordHash = await bcrypt.hash(opts.password ?? DEV_PASSWORD, 8);
  return Employee.create({
    employeeCode: `T${String(codeSeq).padStart(4, '0')}`,
    firstName: opts.firstName ?? 'Test',
    lastName: opts.lastName ?? `User${codeSeq}`,
    email: opts.email ?? `user${codeSeq}@test.local`,
    passwordHash,
    role: opts.role ?? ('EMPLOYEE' as Role),
    department: opts.department ?? 'Engineering',
    designation: opts.designation ?? 'Engineer',
    joiningDate: parseBusinessDate(opts.joiningDate ?? '2022-01-01'),
    managerId: opts.managerId ?? null,
    isActive: opts.isActive ?? true,
  });
}

export async function addHoliday(name: string, date: string) {
  return Holiday.create({ name, date: parseBusinessDate(date) });
}

/** Returns a supertest agent already authenticated as the given credentials. */
export async function loginAgent(email: string, password = DEV_PASSWORD) {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/v1/auth/login')
    .send({ email, password })
    .set('Content-Type', 'application/json');
  return { agent, res };
}
