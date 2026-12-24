import type { RequestHandler } from 'express';
import { ApiError } from '../lib/api-error';
import type { Role } from '../constants/roles';

/**
 * Role gate. Must run after `authenticate`. Coarse-grained by role; fine-grained
 * ownership (e.g. "this employee's own record", "this manager's direct report") is
 * enforced inside the services, because it depends on data relationships.
 */
export function authorize(...allowed: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!allowed.includes(req.user.role)) {
      return next(ApiError.forbidden());
    }
    next();
  };
}
