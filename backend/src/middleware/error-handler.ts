import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import { ApiError } from '../lib/api-error';
import { logger } from '../lib/logger';
import { env } from '../config/env';

/** 404 for any unmatched route. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND'));
};

/**
 * Centralized error handler. Converts known error shapes into the standard error
 * envelope and NEVER leaks stack traces or raw Mongo errors to clients.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'An unexpected error occurred.';
  let details: unknown;

  if (err instanceof ApiError) {
    status = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed.';
    details = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    code = 'INVALID_ID';
    message = `Invalid value for "${err.path}".`;
  } else if ((err as { code?: number }).code === 11000) {
    status = 409;
    code = 'DUPLICATE_KEY';
    const field = Object.keys((err as { keyValue?: Record<string, unknown> }).keyValue ?? {})[0];
    message = field ? `A record with that ${field} already exists.` : 'Duplicate record.';
  }

  if (status >= 500) {
    logger.error({ err, path: req.originalUrl, method: req.method }, 'Unhandled server error');
  } else {
    logger.debug({ code, path: req.originalUrl }, message);
  }

  const payload: Record<string, unknown> = { code, message };
  if (details !== undefined) payload.details = details;
  // Expose stack only in development, and only for 500s, to aid local debugging.
  if (!env.isProduction && status >= 500 && err instanceof Error) {
    payload.stack = err.stack;
  }

  res.status(status).json({ success: false, error: payload });
};
