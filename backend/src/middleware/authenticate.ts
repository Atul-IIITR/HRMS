import type { RequestHandler } from 'express';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../lib/jwt';
import { ApiError } from '../lib/api-error';
import { Employee } from '../modules/employees/employee.model';
import type { AuthUser } from '../types/auth';

/**
 * Authentication guard. Reads the JWT from the HTTP-only cookie, verifies it, then
 * loads the employee FROM THE DATABASE on every request. We never trust the role or
 * status embedded in a token — a deactivated account (or a demoted one) is rejected
 * immediately even if it holds a still-valid JWT.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token) throw ApiError.unauthorized();

    let sub: string;
    try {
      sub = verifyAuthToken(token).sub;
    } catch {
      throw ApiError.unauthorized('Session expired or invalid.', 'INVALID_TOKEN');
    }

    const employee = await Employee.findById(sub)
      .select('employeeCode email firstName lastName role managerId isActive')
      .lean();

    if (!employee) throw ApiError.unauthorized('Account no longer exists.', 'ACCOUNT_NOT_FOUND');
    if (!employee.isActive) {
      throw ApiError.unauthorized('Your account has been deactivated.', 'ACCOUNT_DEACTIVATED');
    }

    const user: AuthUser = {
      id: String(employee._id),
      employeeCode: employee.employeeCode,
      email: employee.email,
      firstName: employee.firstName,
      lastName: employee.lastName,
      role: employee.role,
      managerId: employee.managerId ? String(employee.managerId) : null,
      isActive: employee.isActive,
    };
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};
