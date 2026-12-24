import pino from 'pino';
import { env } from '../config/env';

/**
 * Structured application logger.
 * Pretty-prints in development; emits JSON in production/test for log pipelines.
 * Redaction keeps secrets and sensitive fields out of logs by default.
 */
export const logger = pino({
  level: env.isTest ? 'silent' : env.isProduction ? 'info' : 'debug',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'password',
      'passwordHash',
      '*.password',
      '*.passwordHash',
      'token',
      'apiKey',
      'AI_API_KEY',
    ],
    remove: true,
  },
  transport: env.isProduction || env.isTest
    ? undefined
    : {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname' },
      },
});
