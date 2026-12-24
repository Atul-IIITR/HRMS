import bcrypt from 'bcryptjs';
import mongoose, { type FilterQuery } from 'mongoose';
import { Employee, type EmployeeDoc } from './employee.model';
import { ApiError } from '../../lib/api-error';
import { ROLES, MANAGER_ELIGIBLE_ROLES, type Role } from '../../constants/roles';
import { escapeRegExp } from '../../utils/text';
import { parseBusinessDate } from '../../utils/date';
import type { AuthUser } from '../../types/auth';
import type {
  AdminUpdateEmployeeInput,
  CreateEmployeeInput,
  ListEmployeesQuery,
} from './employee.validation';

const PUBLIC_FIELDS =
  'employeeCode firstName lastName email role department designation joiningDate managerId isActive deactivatedAt createdAt updatedAt';

const BCRYPT_ROUNDS = 10;

type ManagerRef = { id: string; name: string; employeeCode: string } | null;

/** Validate that a prospective manager exists, is active, and holds a manager-eligible role. */
async function assertEligibleManager(managerId: string): Promise<void> {
  const manager = await Employee.findById(managerId).select('role isActive').lean();
  if (!manager) throw ApiError.badRequest('Selected manager does not exist.', 'MANAGER_NOT_FOUND');
  if (!manager.isActive) {
    throw ApiError.badRequest('Selected manager is not active.', 'MANAGER_INACTIVE');
  }
  if (!MANAGER_ELIGIBLE_ROLES.includes(manager.role)) {
    throw ApiError.badRequest(
      'Selected employee is not eligible to be a manager.',
      'MANAGER_INELIGIBLE',
    );
  }
}

/**
 * Walk the prospective manager's reporting chain upward. If it leads back to the
 * employee being assigned, the assignment would create a cycle — reject it.
 */
async function assertNoCircularReporting(employeeId: string, managerId: string): Promise<void> {
  let cursorId: string | null = managerId;
  const guard = new Set<string>();
  while (cursorId) {
    if (cursorId === employeeId) {
      throw ApiError.badRequest(
        'This assignment would create a circular reporting relationship.',
        'CIRCULAR_MANAGER',
      );
    }
    if (guard.has(cursorId)) break; // defensive: existing cycle in data
    guard.add(cursorId);
    const node: { managerId?: mongoose.Types.ObjectId | null } | null = await Employee.findById(
      cursorId,
    )
      .select('managerId')
      .lean();
    cursorId = node?.managerId ? String(node.managerId) : null;
  }
}

async function resolveManagerRefs(
  managerIds: (mongoose.Types.ObjectId | null | undefined)[],
): Promise<Map<string, ManagerRef>> {
  const ids = [...new Set(managerIds.filter(Boolean).map(String))];
  const map = new Map<string, ManagerRef>();
  if (ids.length === 0) return map;
  const managers = await Employee.find({ _id: { $in: ids } })
    .select('firstName lastName employeeCode')
    .lean();
  for (const m of managers) {
    map.set(String(m._id), {
      id: String(m._id),
      name: `${m.firstName} ${m.lastName}`,
      employeeCode: m.employeeCode,
    });
  }
  return map;
}

function serialize(doc: Partial<EmployeeDoc> & { _id: unknown }, manager: ManagerRef = null) {
  return {
    id: String(doc._id),
    employeeCode: doc.employeeCode,
    firstName: doc.firstName,
    lastName: doc.lastName,
    fullName: `${doc.firstName} ${doc.lastName}`,
    email: doc.email,
    role: doc.role,
    department: doc.department,
    designation: doc.designation,
    joiningDate: doc.joiningDate,
    managerId: doc.managerId ? String(doc.managerId) : null,
    manager,
    isActive: doc.isActive,
    deactivatedAt: doc.deactivatedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function createEmployee(input: CreateEmployeeInput) {
  if (input.managerId) {
    await assertEligibleManager(input.managerId);
  }
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  try {
    const created = await Employee.create({
      employeeCode: input.employeeCode,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      passwordHash,
      role: input.role as Role,
      department: input.department,
      designation: input.designation,
      joiningDate: parseBusinessDate(input.joiningDate),
      managerId: input.managerId ?? null,
      isActive: true,
    });
    const managerMap = await resolveManagerRefs([created.managerId]);
    return serialize(created, created.managerId ? managerMap.get(String(created.managerId)) ?? null : null);
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      const field = Object.keys((err as { keyValue?: Record<string, unknown> }).keyValue ?? {})[0];
      throw ApiError.conflict(
        `An employee with that ${field === 'email' ? 'email' : 'employee code'} already exists.`,
        'DUPLICATE_EMPLOYEE',
      );
    }
    throw err;
  }
}

export async function listEmployees(query: ListEmployeesQuery, actor: AuthUser) {
  const filter: FilterQuery<EmployeeDoc> = {};

  // Scope: managers only ever see their own direct reports.
  if (actor.role === ROLES.MANAGER) {
    filter.managerId = new mongoose.Types.ObjectId(actor.id);
  }

  if (query.department) filter.department = query.department;
  if (query.role) filter.role = query.role;
  if (query.isActive !== undefined) filter.isActive = query.isActive;
  if (query.managerId && actor.role === ROLES.HR_ADMIN) {
    filter.managerId = new mongoose.Types.ObjectId(query.managerId);
  }

  if (query.search) {
    const safe = escapeRegExp(query.search);
    const rx = new RegExp(safe, 'i');
    filter.$or = [{ firstName: rx }, { lastName: rx }, { email: rx }, { employeeCode: rx }];
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    Employee.find(filter)
      .select(PUBLIC_FIELDS)
      .sort({ employeeCode: 1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Employee.countDocuments(filter),
  ]);

  const managerMap = await resolveManagerRefs(docs.map((d) => d.managerId));
  const items = docs.map((d) =>
    serialize(d, d.managerId ? managerMap.get(String(d.managerId)) ?? null : null),
  );

  return {
    items,
    meta: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) || 1 },
  };
}

/** Ownership-aware single read. */
export async function getEmployeeById(id: string, actor: AuthUser) {
  const doc = await Employee.findById(id).select(PUBLIC_FIELDS).lean();
  if (!doc) throw ApiError.notFound('Employee not found.', 'EMPLOYEE_NOT_FOUND');

  const isSelf = String(doc._id) === actor.id;
  const isDirectReport = doc.managerId ? String(doc.managerId) === actor.id : false;

  if (actor.role === ROLES.EMPLOYEE && !isSelf) throw ApiError.forbidden();
  if (actor.role === ROLES.MANAGER && !isSelf && !isDirectReport) throw ApiError.forbidden();

  const managerMap = await resolveManagerRefs([doc.managerId]);
  return serialize(doc, doc.managerId ? managerMap.get(String(doc.managerId)) ?? null : null);
}

export async function adminUpdateEmployee(id: string, input: AdminUpdateEmployeeInput) {
  const doc = await Employee.findById(id);
  if (!doc) throw ApiError.notFound('Employee not found.', 'EMPLOYEE_NOT_FOUND');

  doc.firstName = input.firstName;
  doc.lastName = input.lastName;
  doc.email = input.email;
  doc.role = input.role as Role;
  doc.department = input.department;
  doc.designation = input.designation;
  doc.joiningDate = parseBusinessDate(input.joiningDate);

  try {
    await doc.save();
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      throw ApiError.conflict('That email is already in use.', 'DUPLICATE_EMAIL');
    }
    throw err;
  }
  const managerMap = await resolveManagerRefs([doc.managerId]);
  return serialize(doc, doc.managerId ? managerMap.get(String(doc.managerId)) ?? null : null);
}

export async function assignManager(id: string, managerId: string | null) {
  const doc = await Employee.findById(id);
  if (!doc) throw ApiError.notFound('Employee not found.', 'EMPLOYEE_NOT_FOUND');

  if (managerId) {
    if (managerId === id) {
      throw ApiError.badRequest('An employee cannot be their own manager.', 'SELF_MANAGER');
    }
    await assertEligibleManager(managerId);
    await assertNoCircularReporting(id, managerId);
    doc.managerId = new mongoose.Types.ObjectId(managerId);
  } else {
    doc.managerId = null;
  }

  await doc.save();
  const managerMap = await resolveManagerRefs([doc.managerId]);
  return serialize(doc, doc.managerId ? managerMap.get(String(doc.managerId)) ?? null : null);
}

export async function setStatus(id: string, isActive: boolean, actor: AuthUser) {
  if (id === actor.id && !isActive) {
    throw ApiError.badRequest('You cannot deactivate your own account.', 'SELF_DEACTIVATION');
  }
  const doc = await Employee.findById(id);
  if (!doc) throw ApiError.notFound('Employee not found.', 'EMPLOYEE_NOT_FOUND');

  doc.isActive = isActive;
  doc.deactivatedAt = isActive ? null : new Date();
  await doc.save(); // soft operation — attendance & leave history are preserved
  const managerMap = await resolveManagerRefs([doc.managerId]);
  return serialize(doc, doc.managerId ? managerMap.get(String(doc.managerId)) ?? null : null);
}

/** Dropdown/meta options built from live records (no hardcoded lists). */
export async function getEmployeeOptions() {
  const [departments, designations, managers] = await Promise.all([
    Employee.distinct('department'),
    Employee.distinct('designation'),
    Employee.find({ isActive: true, role: { $in: MANAGER_ELIGIBLE_ROLES } })
      .select('firstName lastName employeeCode')
      .sort({ firstName: 1 })
      .lean(),
  ]);

  return {
    departments: departments.sort(),
    designations: designations.sort(),
    roles: Object.values(ROLES),
    managers: managers.map((m) => ({
      id: String(m._id),
      name: `${m.firstName} ${m.lastName}`,
      employeeCode: m.employeeCode,
    })),
  };
}

export async function getProfile(actorId: string) {
  const doc = await Employee.findById(actorId).select(PUBLIC_FIELDS).lean();
  if (!doc) throw ApiError.notFound('Profile not found.', 'PROFILE_NOT_FOUND');
  const managerMap = await resolveManagerRefs([doc.managerId]);
  return serialize(doc, doc.managerId ? managerMap.get(String(doc.managerId)) ?? null : null);
}

export async function updateProfile(actorId: string, input: { firstName: string; lastName: string }) {
  const doc = await Employee.findById(actorId);
  if (!doc) throw ApiError.notFound('Profile not found.', 'PROFILE_NOT_FOUND');
  doc.firstName = input.firstName;
  doc.lastName = input.lastName;
  await doc.save();
  return serialize(doc);
}
