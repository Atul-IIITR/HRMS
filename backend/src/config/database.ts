import mongoose from 'mongoose';
import { env } from './env';
import { logger } from '../lib/logger';

let transactionsEnabled = false;

/** Whether the connected deployment supports multi-document transactions (replica set / mongos). */
export function areTransactionsEnabled(): boolean {
  return transactionsEnabled;
}

const REPLICA_SET_HELP = [
  'Leave operations require MongoDB transactions, which need a replica set.',
  'This project ships a one-command local replica set that does NOT touch your existing MongoDB service:',
  '    npm run db:start      # starts a dedicated mongod (rs0) on port 27018',
  'Then point MONGODB_URI at it (already the default):',
  '    mongodb://127.0.0.1:27018/northwind_hrms?replicaSet=rs0',
  'See README "Replica-set configuration" for details.',
].join('\n');

/** Detect replica-set / transaction support via the hello command. */
async function detectTransactionSupport(): Promise<boolean> {
  try {
    const admin = mongoose.connection.db?.admin();
    if (!admin) return false;
    const info = await admin.command({ hello: 1 });
    return Boolean(info.setName || info.msg === 'isdbgrid');
  } catch {
    return false;
  }
}

export async function connectDatabase(): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);

  mongoose.connection.on('error', (err) => logger.error({ err }, 'MongoDB connection error'));
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));

  await mongoose.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 8000,
    maxPoolSize: 20,
  });

  transactionsEnabled = await detectTransactionSupport();

  logger.info(
    { db: mongoose.connection.name, transactions: transactionsEnabled },
    'MongoDB connected',
  );

  if (!transactionsEnabled) {
    logger.warn(`\n[database] Transactions are NOT available.\n${REPLICA_SET_HELP}\n`);
  }

  return mongoose;
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.connection.close();
}

export { REPLICA_SET_HELP };
