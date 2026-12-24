import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Load backend/.env regardless of the current working directory (root vs backend).
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Centralized, validated application configuration.
 * The server refuses to boot if required variables are missing or malformed,
 * which turns misconfiguration into a clear startup error instead of a runtime surprise.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),

  MONGODB_URI: z
    .string()
    .min(1, 'MONGODB_URI is required')
    .default('mongodb://127.0.0.1:27018/northwind_hrms?replicaSet=rs0'),

  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('1d'),

  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  COMPANY_TIMEZONE: z.string().default('Asia/Kolkata'),

  // AI is optional — the app runs fully without these set.
  AI_PROVIDER: z.enum(['gemini', 'openai', '']).default(''),
  AI_API_KEY: z.string().default(''),
  AI_MODEL: z.string().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
  // eslint-disable-next-line no-console
  console.error(`\n[config] Invalid environment configuration:\n${issues}\n`);
  process.exit(1);
}

const data = parsed.data;

export const env = {
  ...data,
  isProduction: data.NODE_ENV === 'production',
  isTest: data.NODE_ENV === 'test',
  /** True only when a provider AND an API key are configured. */
  aiEnabled: Boolean(data.AI_PROVIDER && data.AI_API_KEY),
} as const;

export type Env = typeof env;
