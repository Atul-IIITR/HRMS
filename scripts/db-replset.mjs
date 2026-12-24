/**
 * Local single-node MongoDB replica set manager (cross-platform).
 *
 * Runs a DEDICATED mongod on port 27018 with its own data directory (.mongo-rs/),
 * so it NEVER touches an existing MongoDB service you may run on 27017. A replica set
 * is required because the leave engine uses multi-document transactions.
 *
 *   node scripts/db-replset.mjs start|stop|status
 */
import { spawn, execSync } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:url';
import { MongoClient } from 'mongodb';

const ROOT = path.resolve(path.dirname(os.fileURLToPath(import.meta.url)), '..');
const RS_DIR = path.join(ROOT, '.mongo-rs');
const DATA_DIR = path.join(RS_DIR, 'data');
const LOG_FILE = path.join(RS_DIR, 'mongod.log');
const PID_FILE = path.join(RS_DIR, 'mongod.pid');
const PORT = Number(process.env.RS_PORT || 27018);
const REPL_SET = 'rs0';
const HOST = `127.0.0.1:${PORT}`;

function log(msg) {
  console.log(`[db-replset] ${msg}`);
}

/** Locate a mongod executable: PATH first, then common Windows install locations. */
function findMongod() {
  try {
    const cmd = process.platform === 'win32' ? 'where mongod' : 'command -v mongod';
    const found = execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().split(/\r?\n/)[0];
    if (found) return found;
  } catch {
    /* not on PATH */
  }
  if (process.platform === 'win32') {
    const base = 'C:\\Program Files\\MongoDB\\Server';
    if (fs.existsSync(base)) {
      const versions = fs.readdirSync(base).sort().reverse();
      for (const v of versions) {
        const exe = path.join(base, v, 'bin', 'mongod.exe');
        if (fs.existsSync(exe)) return exe;
      }
    }
  }
  return null;
}

function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host: '127.0.0.1' });
    socket.setTimeout(1000);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

async function waitForPort(port, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isPortOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

/** Initiate the replica set if needed, then wait until the node is PRIMARY. */
async function ensureReplicaSet() {
  const client = new MongoClient(`mongodb://${HOST}/?directConnection=true`, {
    serverSelectionTimeoutMS: 3000,
  });
  await client.connect();
  const admin = client.db('admin');
  try {
    try {
      await admin.command({ replSetGetStatus: 1 });
      log('Replica set already initiated.');
    } catch (err) {
      if (err.codeName === 'NotYetInitialized' || err.code === 94) {
        log('Initiating replica set rs0...');
        await admin.command({
          replSetInitiate: { _id: REPL_SET, members: [{ _id: 0, host: HOST }] },
        });
      } else if (err.code !== 13 && err.codeName !== 'Unauthorized') {
        throw err;
      }
    }
    // Wait for PRIMARY.
    for (let i = 0; i < 40; i += 1) {
      try {
        const status = await admin.command({ replSetGetStatus: 1 });
        if (status.myState === 1) {
          log('Replica set is PRIMARY and ready.');
          return;
        }
      } catch {
        /* keep waiting */
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error('Timed out waiting for the replica set to become PRIMARY.');
  } finally {
    await client.close();
  }
}

async function start() {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  if (await isPortOpen(PORT)) {
    log(`A mongod is already listening on ${PORT}. Ensuring replica set...`);
    await ensureReplicaSet();
    log(`Ready: mongodb://${HOST}/northwind_hrms?replicaSet=${REPL_SET}`);
    return;
  }

  const mongod = findMongod();
  if (!mongod) {
    console.error(
      '\n[db-replset] Could not find "mongod". Install MongoDB Community Server, or add mongod to PATH.\n' +
        'Download: https://www.mongodb.com/try/download/community\n',
    );
    process.exit(1);
  }

  log(`Starting mongod (${mongod}) on port ${PORT} with replSet ${REPL_SET}...`);
  const out = fs.openSync(LOG_FILE, 'a');
  const child = spawn(
    mongod,
    ['--replSet', REPL_SET, '--port', String(PORT), '--dbpath', DATA_DIR, '--bind_ip', '127.0.0.1'],
    { detached: true, stdio: ['ignore', out, out] },
  );
  child.unref();
  fs.writeFileSync(PID_FILE, String(child.pid));

  if (!(await waitForPort(PORT))) {
    console.error(`[db-replset] mongod did not open port ${PORT}. See ${LOG_FILE}`);
    process.exit(1);
  }
  await ensureReplicaSet();
  log(`Ready: mongodb://${HOST}/northwind_hrms?replicaSet=${REPL_SET}`);
}

async function stop() {
  if (!(await isPortOpen(PORT))) {
    log(`Nothing listening on ${PORT}.`);
    return;
  }
  try {
    const client = new MongoClient(`mongodb://${HOST}/?directConnection=true`, {
      serverSelectionTimeoutMS: 3000,
    });
    await client.connect();
    try {
      await client.db('admin').command({ shutdown: 1 });
    } catch {
      /* shutdown closes the connection — expected */
    }
    await client.close().catch(() => {});
    log('Sent shutdown command to mongod.');
  } catch {
    // Fallback: kill by stored PID.
    if (fs.existsSync(PID_FILE)) {
      const pid = Number(fs.readFileSync(PID_FILE, 'utf8'));
      try {
        process.kill(pid);
        log(`Killed mongod pid ${pid}.`);
      } catch {
        log('Could not stop mongod automatically; stop it manually.');
      }
    }
  }
}

async function status() {
  const open = await isPortOpen(PORT);
  log(`Port ${PORT}: ${open ? 'OPEN' : 'closed'}`);
  if (open) {
    try {
      const client = new MongoClient(`mongodb://${HOST}/?directConnection=true`, {
        serverSelectionTimeoutMS: 3000,
      });
      await client.connect();
      const s = await client.db('admin').command({ replSetGetStatus: 1 }).catch(() => null);
      log(s ? `Replica set: ${s.set}, state: ${s.myState === 1 ? 'PRIMARY' : s.myState}` : 'Not a replica set.');
      await client.close();
    } catch {
      log('Could not query replica set status.');
    }
  }
}

const action = process.argv[2] || 'start';
const actions = { start, stop, status };
(actions[action] ?? (() => {
  console.error('Usage: node scripts/db-replset.mjs start|stop|status');
  process.exit(1);
}))().catch((err) => {
  console.error('[db-replset] Error:', err.message);
  process.exit(1);
});
