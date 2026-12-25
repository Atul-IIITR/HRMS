import path from 'node:path';

/**
 * Absolute path to the repo-root `data/` folder.
 *
 * This file lives at `backend/src/config/` during development and compiles to
 * `backend/dist/config/` for production — both are exactly three levels below the
 * repo root, so `../../../data` points at the right folder no matter where you
 * start the app from. (`__dirname` is based on this file's location, not the
 * current working directory.)
 */
export const DATA_DIR = path.resolve(__dirname, '../../../data');

/** One folder per kind of data file. */
export const DATA_PATHS = {
  employees: path.join(DATA_DIR, 'employees'),
  holidays: path.join(DATA_DIR, 'holidays'),
  policy: path.join(DATA_DIR, 'policy'),
  jobDescription: path.join(DATA_DIR, 'job-description'),
  resumes: path.join(DATA_DIR, 'resumes'),
} as const;
