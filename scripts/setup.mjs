/**
 * One-command local setup (cross-platform). Safe to re-run; never does a destructive reset.
 *
 *   1. Ensure backend/.env exists (generate a strong JWT_SECRET on first run).
 *   2. Ensure seed fixtures exist (generate synthetic ones if the real files are absent).
 *   3. Ensure a transaction-capable MongoDB for the configured MONGODB_URI:
 *        - URI on :27018  -> start the bundled dedicated replica set (no admin needed).
 *        - URI on :27017  -> probe your local MongoDB; if it is a standalone, print the
 *          one-time, data-safe, admin step to enable single-node replica-set mode.
 *   4. Verify connectivity + transaction support.
 *   5. Seed employees + holidays (idempotent) and ensure indexes.
 *
 * Run: npm run setup
 */
import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:url';
import { MongoClient } from 'mongodb';

const ROOT = path.resolve(path.dirname(os.fileURLToPath(import.meta.url)), '..');
const run = (cmd) => execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
const step = (n, msg) => console.log(`\n\u001b[36m[setup ${n}/5]\u001b[0m ${msg}`);
const warn = (msg) => console.log(`\u001b[33m${msg}\u001b[0m`);

// 1) backend/.env
step(1, 'Checking backend/.env');
const envPath = path.join(ROOT, 'backend', '.env');
const examplePath = path.join(ROOT, 'backend', '.env.example');
if (!fs.existsSync(envPath)) {
  const example = fs.readFileSync(examplePath, 'utf8');
  const secret = crypto.randomBytes(48).toString('hex');
  const content = example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`);
  fs.writeFileSync(envPath, content);
  console.log('  Created backend/.env with a generated JWT_SECRET.');
} else {
  console.log('  backend/.env already present — leaving it untouched.');
}

// 2) Seed fixtures
step(2, 'Checking seed fixtures');
const empDir = path.join(ROOT, 'data', 'employees');
const hasEmployeeFile = fs.existsSync(empDir) && fs.readdirSync(empDir).some((f) => /\.(json|csv)$/i.test(f));
if (!hasEmployeeFile) {
  console.log('  No employee data file found — generating synthetic fixtures.');
  run('node scripts/gen-fixtures.mjs');
} else {
  console.log('  Employee data file found.');
}

/** Read MONGODB_URI from backend/.env, falling back to the app default. */
function readMongoUri() {
  const txt = fs.readFileSync(envPath, 'utf8');
  const m = txt.match(/^MONGODB_URI=(.*)$/m);
  return (m && m[1].trim()) || 'mongodb://127.0.0.1:27017/hrmsportal';
}

/** host:port from a mongodb URI (first host only — enough for local setups). */
function hostPortOf(uri) {
  const m = uri.match(/^mongodb:\/\/([^/?]+)/i);
  const authority = (m && m[1]) || '127.0.0.1:27017';
  const hostPart = authority.split('@').pop(); // strip credentials if any
  return hostPart.split(',')[0];
}

/** Probe a mongod directly: { reachable, isReplicaSet }. */
async function probe(hostPort) {
  const client = new MongoClient(`mongodb://${hostPort}/?directConnection=true`, {
    serverSelectionTimeoutMS: 3000,
  });
  try {
    await client.connect();
    const info = await client.db('admin').command({ hello: 1 });
    return { reachable: true, isReplicaSet: Boolean(info.setName || info.msg === 'isdbgrid') };
  } catch {
    return { reachable: false, isReplicaSet: false };
  } finally {
    await client.close().catch(() => {});
  }
}

async function main() {
  const uri = readMongoUri();
  const hostPort = hostPortOf(uri);
  const isBundled = hostPort.includes(':27018');

  step(3, `Ensuring a transaction-capable MongoDB (${hostPort})`);

  if (isBundled) {
    // Bundled dedicated replica set — start + initiate it ourselves (no admin needed).
    run('node scripts/db-replset.mjs start');
  } else {
    const result = await probe(hostPort);
    if (!result.reachable) {
      warn(`  Could not reach MongoDB at ${hostPort}.`);
      warn('  Start your local MongoDB service, or switch to the bundled replica set:');
      warn('    npm run db:start   and set MONGODB_URI=mongodb://127.0.0.1:27018/hrmsportal?replicaSet=rs0');
      process.exit(1);
    }
    if (result.isReplicaSet) {
      console.log('  MongoDB is reachable and already in replica-set mode. Transactions OK.');
    } else {
      warn('  MongoDB is reachable but running as a STANDALONE (no transactions).');
      warn('  Leave features need a replica set. Enable single-node replica-set mode ONCE');
      warn('  (data-safe + reversible) in an Administrator PowerShell:');
      warn('    powershell -ExecutionPolicy Bypass -File scripts\\enable-replicaset-27017.ps1');
      warn('  (Alternative, no admin: npm run db:start, then use the :27018 URI.)');
      warn('  Seeding will continue now; enable the replica set before using leave features.');
    }
  }

  // 4 & 5) Verify + seed (the seed script connects, checks transactions, syncs indexes, imports data)
  step(4, 'Verifying connection + transactions and seeding data');
  run('npm run seed');

  step(5, 'Done');
  console.log(
    [
      '',
      '\u001b[32mSetup complete.\u001b[0m Next:',
      '  npm run dev      # start backend (5000) + frontend (5173)',
      '',
      '  Demo logins (password: Password123!):',
      '    HR admin  → hr@northwind.test',
      '    Manager   → manager@northwind.test',
      '    Employee  → employee@northwind.test',
      '',
    ].join('\n'),
  );
}

main().catch((err) => {
  console.error(`[setup] Error: ${err.message}`);
  process.exit(1);
});
