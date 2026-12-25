// Runs before any test module is imported (vitest setupFiles).
// Tests run against the bundled, ephemeral replica set on :27018 and an isolated
// `_test` database, so they NEVER touch your real development data on :27017 and
// need no admin rights. `npm test` ensures this replica set is running first.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27018/hrmsportal_test?replicaSet=rs0';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key-at-least-16-characters-long';
process.env.AI_PROVIDER = '';
process.env.AI_API_KEY = '';
