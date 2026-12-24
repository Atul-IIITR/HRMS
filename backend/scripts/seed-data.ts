import fs from 'node:fs';
import path from 'node:path';
import { DATA_PATHS } from '../src/config/paths';

export interface SeedEmployee {
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  department: string;
  designation: string;
  joiningDate: string;
  managerCode: string | null;
  password?: string;
}

export interface SeedHoliday {
  name: string;
  date: string;
}

/** Pick the authoritative file in a folder: prefer a non-synthetic ("real") json/csv. */
function selectDataFile(dir: string): string | null {
  if (!fs.existsSync(dir)) return null;
  const files = fs
    .readdirSync(dir)
    .filter((f) => /\.(json|csv)$/i.test(f) && !f.startsWith('.'));
  if (files.length === 0) return null;
  const real = files.find((f) => !/seed/i.test(f));
  const chosen = real ?? files.find((f) => /\.seed\.json$/i.test(f)) ?? files[0];
  return path.join(dir, chosen);
}

/** Minimal, dependency-free CSV parser (handles quoted fields and commas within quotes). */
function parseCsv(content: string): Record<string, string>[] {
  const rows: string[][] = [];
  let field = '';
  let row: string[] = [];
  let inQuotes = false;
  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i];
    if (inQuotes) {
      if (ch === '"' && content[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && content[i + 1] === '\n') i += 1;
      if (field.length > 0 || row.length > 0) {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      }
    } else field += ch;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => (obj[h] = (r[i] ?? '').trim()));
    return obj;
  });
}

export function loadEmployees(): { source: string; employees: SeedEmployee[] } {
  const file = selectDataFile(DATA_PATHS.employees);
  if (!file) throw new Error(`No employee data file found in ${DATA_PATHS.employees}`);
  const raw = fs.readFileSync(file, 'utf8');

  let records: Record<string, unknown>[];
  if (file.endsWith('.json')) {
    const parsed = JSON.parse(raw);
    records = Array.isArray(parsed) ? parsed : parsed.employees ?? [];
  } else {
    records = parseCsv(raw);
  }

  const employees: SeedEmployee[] = records.map((r, i) => {
    const mgr = (r.managerCode ?? r.managerId ?? '') as string;
    const required = ['employeeCode', 'firstName', 'lastName', 'email', 'role', 'department', 'designation', 'joiningDate'];
    for (const key of required) {
      if (!r[key]) throw new Error(`Employee row ${i + 1} is missing "${key}" in ${path.basename(file)}`);
    }
    return {
      employeeCode: String(r.employeeCode).trim(),
      firstName: String(r.firstName).trim(),
      lastName: String(r.lastName).trim(),
      email: String(r.email).trim().toLowerCase(),
      role: String(r.role).trim(),
      department: String(r.department).trim(),
      designation: String(r.designation).trim(),
      joiningDate: String(r.joiningDate).trim(),
      managerCode: mgr ? String(mgr).trim() : null,
      password: r.password ? String(r.password) : undefined,
    };
  });

  return { source: path.basename(file), employees };
}

export function loadHolidays(): { source: string; holidays: SeedHoliday[] } {
  const file = selectDataFile(DATA_PATHS.holidays);
  if (!file) return { source: '(none)', holidays: [] };
  const raw = fs.readFileSync(file, 'utf8');

  let records: Record<string, unknown>[];
  if (file.endsWith('.json')) {
    const parsed = JSON.parse(raw);
    records = Array.isArray(parsed) ? parsed : parsed.holidays ?? [];
  } else {
    records = parseCsv(raw);
  }

  const holidays = records
    .filter((r) => r.name && r.date)
    .map((r) => ({ name: String(r.name).trim(), date: String(r.date).trim() }));
  return { source: path.basename(file), holidays };
}
