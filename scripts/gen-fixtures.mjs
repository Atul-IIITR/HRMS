/**
 * Generates CLEARLY-SYNTHETIC development fixtures for local runs and the assessment
 * demo, because the real supplied employee/holiday files were not present in the
 * workspace. Deterministic (no randomness) so the dataset is stable across runs.
 *
 * Reviewers with the real files should drop them into data/employees and data/holidays
 * (JSON or CSV) — the seed loader prefers a file named with "real" or any non-synthetic
 * file; see data/README.md. These fixtures never claim to be official company records.
 *
 * Run: node scripts/gen-fixtures.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'data');

const firstNames = [
  'Aarav', 'Diya', 'Vivaan', 'Ananya', 'Aditya', 'Isha', 'Arjun', 'Saanvi', 'Reyansh', 'Myra',
  'Kabir', 'Anika', 'Ishaan', 'Navya', 'Shaurya', 'Aadhya', 'Dhruv', 'Kiara', 'Rudra', 'Pari',
  'Krishna', 'Riya', 'Ayaan', 'Siya', 'Vihaan', 'Aarohi', 'Arnav', 'Prisha', 'Yug', 'Tara',
  'Neel', 'Mira', 'Rohan', 'Nisha', 'Karan', 'Pooja', 'Varun', 'Sneha', 'Rahul', 'Meera',
];
const lastNames = [
  'Sharma', 'Verma', 'Patel', 'Reddy', 'Nair', 'Iyer', 'Gupta', 'Mehta', 'Rao', 'Singh',
  'Kapoor', 'Joshi', 'Chopra', 'Bose', 'Das', 'Menon', 'Pillai', 'Agarwal', 'Bhat', 'Shah',
];

const departments = {
  Engineering: ['Software Engineer', 'Senior Software Engineer', 'QA Engineer', 'DevOps Engineer'],
  Sales: ['Sales Executive', 'Account Manager', 'Sales Associate'],
  Marketing: ['Marketing Executive', 'Content Specialist', 'SEO Analyst'],
  Finance: ['Accountant', 'Financial Analyst', 'Payroll Specialist'],
  Operations: ['Operations Executive', 'Support Specialist', 'Logistics Coordinator'],
};

const DEV_PASSWORD = 'Password123!';
const pad = (n) => String(n).padStart(3, '0');

const employees = [];
let idx = 0;
const code = () => `EMP${pad(++idx)}`;

function email(first, last) {
  return `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, '') + '@northwind.test';
}

// 1) HR admin (demo login).
const hr = {
  employeeCode: code(),
  firstName: 'Priya',
  lastName: 'Sharma',
  email: 'hr@northwind.test',
  role: 'HR_ADMIN',
  department: 'People Ops',
  designation: 'HR Manager',
  joiningDate: '2019-04-01',
  managerCode: null,
  password: DEV_PASSWORD,
};
employees.push(hr);

// 2) One manager per department; all report to HR. First manager is the demo manager login.
const deptNames = Object.keys(departments);
const managers = deptNames.map((dept, i) => {
  const first = firstNames[i + 1];
  const last = lastNames[i + 1];
  return {
    employeeCode: code(),
    firstName: first,
    lastName: last,
    email: i === 0 ? 'manager@northwind.test' : email(first, last),
    role: 'MANAGER',
    department: dept,
    designation: `${dept} Manager`,
    joiningDate: `${2020 + i}-0${(i % 9) + 1}-15`,
    managerCode: hr.employeeCode,
    password: DEV_PASSWORD,
  };
});
employees.push(...managers);

// 3) 34 employees spread across managers/departments; a few mid-2026 joiners for pro-rata.
const total = 40;
let n = 0;
while (employees.length < total) {
  const first = firstNames[(idx + 3) % firstNames.length];
  const last = lastNames[(idx + 7) % lastNames.length];
  const mgr = managers[n % managers.length];
  const dept = mgr.department;
  const designations = departments[dept];
  const designation = designations[n % designations.length];

  // Deterministic joining dates: most tenured, a few joined in 2026 (mid-year) for pro-rata tests.
  const joinYears = ['2021-06-10', '2022-02-20', '2023-09-05', '2024-11-12', '2026-03-18', '2026-07-01'];
  const joiningDate = joinYears[n % joinYears.length];

  const first2 = n % 4 === 0 ? firstNames[(idx + 11) % firstNames.length] : first;
  const emp = {
    employeeCode: code(),
    firstName: first2,
    lastName: last,
    email: '',
    role: 'EMPLOYEE',
    department: dept,
    designation,
    joiningDate,
    managerCode: mgr.employeeCode,
    password: DEV_PASSWORD,
  };
  // Ensure unique email by appending the code when needed.
  emp.email = `${first2}.${last}.${emp.employeeCode}`.toLowerCase().replace(/[^a-z0-9.]/g, '') + '@northwind.test';
  // The very first employee under the demo manager gets a friendly demo login.
  if (n === 0) emp.email = 'employee@northwind.test';
  employees.push(emp);
  n += 1;
}

// India 2026 public holidays (synthetic fixture; verify against the official list for production).
const holidays = [
  { name: 'New Year’s Day', date: '2026-01-01' },
  { name: 'Republic Day', date: '2026-01-26' },
  { name: 'Holi', date: '2026-03-04' },
  { name: 'Good Friday', date: '2026-04-03' },
  { name: 'Independence Day', date: '2026-08-15' },
  { name: 'Gandhi Jayanti', date: '2026-10-02' },
  { name: 'Diwali', date: '2026-11-08' },
  { name: 'Christmas Day', date: '2026-12-25' },
];

const banner = {
  _note: 'SYNTHETIC DEVELOPMENT FIXTURE — not official company data. See data/README.md.',
};

fs.mkdirSync(path.join(dataDir, 'employees'), { recursive: true });
fs.mkdirSync(path.join(dataDir, 'holidays'), { recursive: true });

fs.writeFileSync(
  path.join(dataDir, 'employees', 'employees.seed.json'),
  JSON.stringify({ ...banner, employees }, null, 2),
);
fs.writeFileSync(
  path.join(dataDir, 'holidays', 'holidays.seed.json'),
  JSON.stringify({ ...banner, holidays }, null, 2),
);

console.log(`Wrote ${employees.length} employees and ${holidays.length} holidays to data/.`);
console.log('Demo logins: hr@northwind.test / manager@northwind.test / employee@northwind.test (password: Password123!)');
