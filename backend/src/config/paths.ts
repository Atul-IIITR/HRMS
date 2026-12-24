import fs from 'node:fs';
import path from 'node:path';

/**
 * Locate the repo-root `data/` directory by walking up from this file until a
 * folder containing `data/` is found. Works both under tsx (src/) and compiled
 * output (dist/), and regardless of the current working directory.
 */
function resolveDataDir(): string {
  let dir = __dirname;
  for (let i = 0; i < 8; i += 1) {
    const candidate = path.join(dir, 'data');
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  // Fallback: repo root is two levels above backend/src.
  return path.resolve(__dirname, '../../../data');
}

export const DATA_DIR = resolveDataDir();

export const DATA_PATHS = {
  employees: path.join(DATA_DIR, 'employees'),
  holidays: path.join(DATA_DIR, 'holidays'),
  policy: path.join(DATA_DIR, 'policy'),
  jobDescription: path.join(DATA_DIR, 'job-description'),
  resumes: path.join(DATA_DIR, 'resumes'),
} as const;
