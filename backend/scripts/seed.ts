/**
 * Idempotent seed script. Loads the authoritative employee + holiday files into MongoDB.
 *
 * Non-destructive by design:
 *   - existing employees (matched by employeeCode) are left untouched, so manager
 *     reassignments or edits made in the app are never overwritten on re-seed;
 *   - only newly inserted employees get their managerCode resolved to a managerId;
 *   - holidays are upserted by date.
 *
 * Run: npm run seed
 */
import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../src/config/database';
import { Employee } from '../src/modules/employees/employee.model';
import { Holiday } from '../src/modules/holidays/holiday.model';
import { logger } from '../src/lib/logger';
import { parseBusinessDate } from '../src/utils/date';
import { ALL_ROLES, type Role } from '../src/constants/roles';
import { loadEmployees, loadHolidays } from './seed-data';

const DEV_PASSWORD = 'Password123!';
const BCRYPT_ROUNDS = 10;

async function seedHolidays(): Promise<number> {
  const { source, holidays } = loadHolidays();
  let upserts = 0;
  for (const h of holidays) {
    const date = parseBusinessDate(h.date);
    const res = await Holiday.updateOne({ date }, { $set: { name: h.name, date } }, { upsert: true });
    if (res.upsertedCount || res.modifiedCount) upserts += 1;
  }
  logger.info({ source, total: holidays.length }, 'Holidays seeded');
  return upserts;
}

async function seedEmployees(): Promise<{ inserted: number; skipped: number }> {
  const { source, employees } = loadEmployees();

  // Validate roles up front for a clear error.
  for (const e of employees) {
    if (!ALL_ROLES.includes(e.role as Role)) {
      throw new Error(`Employee ${e.employeeCode} has invalid role "${e.role}"`);
    }
  }

  const existingCodes = new Set(
    (await Employee.find({}).select('employeeCode').lean()).map((e) => e.employeeCode),
  );

  const newlyInserted: string[] = [];
  let skipped = 0;

  for (const e of employees) {
    if (existingCodes.has(e.employeeCode)) {
      skipped += 1;
      continue;
    }
    const passwordHash = await bcrypt.hash(e.password ?? DEV_PASSWORD, BCRYPT_ROUNDS);
    await Employee.create({
      employeeCode: e.employeeCode,
      firstName: e.firstName,
      lastName: e.lastName,
      email: e.email,
      passwordHash,
      role: e.role as Role,
      department: e.department,
      designation: e.designation,
      joiningDate: parseBusinessDate(e.joiningDate),
      managerId: null, // resolved below
      isActive: true,
    });
    newlyInserted.push(e.employeeCode);
  }

  // Resolve managerCode -> managerId for the employees we just inserted.
  if (newlyInserted.length > 0) {
    const codeToId = new Map(
      (await Employee.find({}).select('employeeCode').lean()).map((e) => [e.employeeCode, e._id]),
    );
    for (const e of employees) {
      if (!newlyInserted.includes(e.employeeCode) || !e.managerCode) continue;
      const managerId = codeToId.get(e.managerCode);
      if (managerId) await Employee.updateOne({ employeeCode: e.employeeCode }, { $set: { managerId } });
    }
  }

  logger.info({ source, inserted: newlyInserted.length, skipped }, 'Employees seeded');
  return { inserted: newlyInserted.length, skipped };
}

async function main() {
  await connectDatabase();
  // Ensure indexes match the schemas (unique employeeCode/email, attendance compound, etc.).
  await Promise.all([Employee.syncIndexes(), Holiday.syncIndexes()]);

  const holidays = await seedHolidays();
  const emp = await seedEmployees();

  // eslint-disable-next-line no-console
  console.log(
    [
      '',
      '✔ Seed complete.',
      `  Employees inserted: ${emp.inserted}, already present: ${emp.skipped}`,
      `  Holidays upserted:  ${holidays}`,
      '',
      '  Demo logins (password: Password123!):',
      '    HR admin  → hr@northwind.test',
      '    Manager   → manager@northwind.test',
      '    Employee  → employee@northwind.test',
      '',
    ].join('\n'),
  );

  await disconnectDatabase();
  process.exit(0);
}

main().catch((err) => {
  logger.error({ err }, 'Seed failed');
  process.exit(1);
});
