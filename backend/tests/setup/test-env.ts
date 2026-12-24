// Runs before any test module is imported (vitest setupFiles).
// Point the app at an isolated TEST database on the dev replica set, and ensure a JWT secret.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27018/northwind_hrms_test?replicaSet=rs0';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key-at-least-16-characters-long';
process.env.AI_PROVIDER = '';
process.env.AI_API_KEY = '';
