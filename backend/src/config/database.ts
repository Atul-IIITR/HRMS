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
  'Option A (use your MongoDB on 27017): enable a single-node replica set once',
  '  — data-safe and reversible — by running, in an Administrator PowerShell:',
  '    powershell -ExecutionPolicy Bypass -File scripts\\enable-replicaset-27017.ps1',
  'Option B (no admin needed): use the bundled dedicated replica set on 27018:',
  '    npm run db:start      # starts a dedicated mongod (rs0) on port 27018',
  '  then set MONGODB_URI=mongodb://127.0.0.1:27018/hrmsportal?replicaSet=rs0',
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
