import mongoose, { type ClientSession } from 'mongoose';
import { areTransactionsEnabled, REPLICA_SET_HELP } from '../config/database';
import { ApiError } from './api-error';
import { logger } from './logger';

const MAX_RETRIES = 6;

/**
 * Runs `work` inside a MongoDB transaction and retries on transient transaction
 * errors / write conflicts (bounded). Write conflicts are exactly how we serialize
 * concurrent leave operations on the same employee document — the loser retries
 * and re-reads committed state. See docs/DATABASE_DESIGN.md.
 *
 * Refuses to run (503 with setup help) if the deployment has no transaction support,
 * so we never silently fall back to unsafe non-transactional writes.
 */
export async function withTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  if (!areTransactionsEnabled()) {
    throw ApiError.serviceUnavailable(
      `This operation requires MongoDB transactions (replica set).\n${REPLICA_SET_HELP}`,
      'TRANSACTIONS_UNAVAILABLE',
    );
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    const session = await mongoose.startSession();
    try {
      let result!: T;
      await session.withTransaction(async () => {
        result = await work(session);
      });
      return result;
    } catch (err) {
      lastError = err;
      const labels = (err as { errorLabels?: string[] }).errorLabels ?? [];
      const retriable =
        labels.includes('TransientTransactionError') ||
        (err as { code?: number }).code === 112; // WriteConflict
      if (!retriable || attempt === MAX_RETRIES) break;
      logger.warn({ attempt }, 'Transaction write-conflict, retrying');
    } finally {
      await session.endSession();
    }
  }

  if (lastError instanceof ApiError) throw lastError;
  throw lastError;
}
