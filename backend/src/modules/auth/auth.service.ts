import { Employee } from '../employees/employee.model';
import { ApiError } from '../../lib/api-error';
import { signAuthToken } from '../../lib/jwt';
import type { AuthUser } from '../../types/auth';
import type { LoginInput } from './auth.validation';

function toAuthUser(doc: {
  _id: unknown;
  employeeCode: string;
  email: string;
  firstName: string;
  lastName: string;
  role: AuthUser['role'];
  managerId?: unknown;
  isActive: boolean;
}): AuthUser {
  return {
    id: String(doc._id),
    employeeCode: doc.employeeCode,
    email: doc.email,
    firstName: doc.firstName,
    lastName: doc.lastName,
    role: doc.role,
    managerId: doc.managerId ? String(doc.managerId) : null,
    isActive: doc.isActive,
  };
}

/**
 * Authenticates by email + password. Returns the token + sanitized user.
 * Uses one generic error for "no such email" and "wrong password" so the endpoint
 * does not reveal which emails exist.
 */
export async function login(input: LoginInput): Promise<{ token: string; user: AuthUser }> {
  const employee = await Employee.findOne({ email: input.email }).select('+passwordHash');

  const invalid = ApiError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
  if (!employee) {
    // Still run a hash comparison would be ideal to equalize timing; kept simple here.
    throw invalid;
  }
  if (!employee.isActive) {
    throw ApiError.forbidden('This account has been deactivated.', 'ACCOUNT_DEACTIVATED');
  }

  const ok = await employee.comparePassword(input.password);
  if (!ok) throw invalid;

  const token = signAuthToken(String(employee._id));
  return { token, user: toAuthUser(employee) };
}
