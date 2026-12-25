/**
 * Initiate a SINGLE-NODE replica set on an already-running mongod, then wait
 * until it reports PRIMARY. Safe to run repeatedly (no-op if already initiated).
 *
 * This does NOT start or stop any mongod and does NOT delete data. It only runs
 * the one-time `replSetInitiate` admin command that a freshly replSet-enabled
 * mongod needs before it can serve multi-document transactions.
 *
 *   node scripts/rs-initiate.mjs [host:port] [replSetName]
 *
 * Defaults: 127.0.0.1:27017  rs0
 */
import { MongoClient } from 'mongodb';

const HOST = process.argv[2] || '127.0.0.1:27017';
const REPL_SET = process.argv[3] || 'rs0';

function log(msg) {
  console.log(`[rs-initiate] ${msg}`);
}

async function main() {
  const client = new MongoClient(`mongodb://${HOST}/?directConnection=true`, {
    serverSelectionTimeoutMS: 4000,
  });
  await client.connect();
  const admin = client.db('admin');
  try {
    try {
      const status = await admin.command({ replSetGetStatus: 1 });
      log(`Replica set "${status.set}" already initiated (state ${status.myState}).`);
    } catch (err) {
      if (err.codeName === 'NotYetInitialized' || err.code === 94) {
        log(`Initiating single-node replica set "${REPL_SET}" with member ${HOST}...`);
        await admin.command({
          replSetInitiate: { _id: REPL_SET, members: [{ _id: 0, host: HOST }] },
        });
      } else {
        throw err;
      }
    }

    // Wait until this node becomes PRIMARY (myState === 1).
    for (let i = 0; i < 60; i += 1) {
      try {
        const s = await admin.command({ replSetGetStatus: 1 });
        if (s.myState === 1) {
          log('Replica set is PRIMARY and ready for transactions.');
          return;
        }
      } catch {
        /* keep waiting while it elects */
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error('Timed out waiting for the node to become PRIMARY.');
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(`[rs-initiate] Error: ${err.message}`);
  process.exit(1);
});
