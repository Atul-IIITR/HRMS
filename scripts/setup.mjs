/**
 * One-command local setup (cross-platform). Safe to re-run; never does a destructive reset.
 *
 *   1. Ensure backend/.env exists (generate a strong JWT_SECRET on first run).
 *   2. Ensure seed fixtures exist (generate synthetic ones if the real files are absent).
 *   3. Start the dedicated local replica set (port 27018) — does not touch other mongods.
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

const ROOT = path.resolve(path.dirname(os.fileURLToPath(import.meta.url)), '..');
const run = (cmd) => execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
const step = (n, msg) => console.log(`\n\u001b[36m[setup ${n}/5]\u001b[0m ${msg}`);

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

// 3) Replica set
step(3, 'Starting local MongoDB replica set (port 27018)');
run('node scripts/db-replset.mjs start');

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
