import type { RequestHandler } from 'express';
import { ZodError, type ZodTypeAny } from 'zod';
import { ApiError } from '../lib/api-error';

interface Schemas {
  body?: ZodTypeAny;
  params?: ZodTypeAny;
  query?: ZodTypeAny;
}

/**
 * Validates request parts against Zod schemas and replaces them with the parsed,
 * typed result. This is the ONLY place untrusted input becomes trusted — it also
 * strips unknown keys, which is our first line of defence against mass assignment
 * and NoSQL-operator injection (no raw client object ever reaches a Mongo filter).
 */
export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    try {
      if (schemas.params) req.params = schemas.params.parse(req.params);
      if (schemas.query) Object.assign(req.query, schemas.query.parse(req.query));
      if (schemas.body) req.body = schemas.body.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
        next(ApiError.badRequest('Validation failed.', 'VALIDATION_ERROR', details));
        return;
      }
      next(err);
    }
  };
}
