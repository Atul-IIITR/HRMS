# Northwind HRMS

An AI-powered HR management portal for **Northwind Labs** (a fictional 40-person company),
built as a MERN + TypeScript monorepo. It covers employees, attendance, a correct leave
engine with MongoDB transactions, a role-aware dashboard, and two real-LLM AI features
(policy assistant + resume screening) that degrade gracefully when no API key is set.

> Built for the Antino technical assessment (Round 1).

**▶ Demo video:** [`HRMS_Demo.mp4`](HRMS_Demo.mp4) (download to play) &nbsp;·&nbsp;
**📄 Test report:** [PDF](docs/HRMS_E2E_Test_Report.pdf) / [Markdown](docs/E2E_TEST_REPORT.md) &nbsp;·&nbsp;
**📝 One-page note:** [PDF](docs/HRMS_Submission_Note.pdf) / [Markdown](docs/SUBMISSION_NOTE.md)

---

## Table of contents

- [Screenshots & end-to-end test report](#screenshots--end-to-end-test-report)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Folder structure](#folder-structure)
- [Database design](#database-design)
- [Prerequisites](#prerequisites)
- [Local setup (3 commands)](#local-setup-3-commands)
- [Replica-set configuration](#replica-set-configuration)
- [Environment variables](#environment-variables)
- [Seed data](#seed-data)
- [Demo credentials](#demo-credentials)
- [Application URLs](#application-urls)
- [API overview](#api-overview)
- [Role → permission matrix](#role--permission-matrix)
- [Leave business rules](#leave-business-rules)
- [AI configuration & disabled behavior](#ai-configuration--disabled-behavior)
- [Testing](#testing)
- [Assumptions & decisions](#assumptions--decisions)
- [Known limitations](#known-limitations)

---

## Screenshots & end-to-end test report

Every core flow was verified **end-to-end** against the live backend, a real MongoDB replica set,
and the live Gemini API — **17 / 17 API steps passed** and each flow was captured in the UI.

▶ Demo video: [`HRMS_Demo.mp4`](HRMS_Demo.mp4) &nbsp;·&nbsp;
📄 Full report: [`docs/E2E_TEST_REPORT.md`](docs/E2E_TEST_REPORT.md) &nbsp;·&nbsp;
📎 PDF (ready to send): [`docs/HRMS_E2E_Test_Report.pdf`](docs/HRMS_E2E_Test_Report.pdf)

<table>
<tr>
<td width="50%"><img src="docs/screenshots/01-login.png" alt="Login"/><br/><sub><b>1. Login</b> — demo-role dropdown pre-fills credentials; password show/hide (eye) toggle. Sign-in still verifies against the database.</sub></td>
<td width="50%"><img src="docs/screenshots/02-dashboard-hr.png" alt="HR dashboard"/><br/><sub><b>2. Dashboard (HR Admin)</b> — role-aware metrics: headcount, today's attendance, pending approvals, recent leave.</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/03-employees-list.png" alt="Employees"/><br/><sub><b>3. Employees</b> — paginated directory with search and department / role / status filters.</sub></td>
<td width="50%"><img src="docs/screenshots/04-employee-create.png" alt="Add employee"/><br/><sub><b>4. Add employee</b> — create form with the role dropdown; password is hashed (bcrypt) server-side.</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/05-leave-apply.png" alt="Apply leave"/><br/><sub><b>5. Apply for leave (Employee)</b> — leave type, date range and reason; live balance shown above.</sub></td>
<td width="50%"><img src="docs/screenshots/06-leave-approve.png" alt="Approvals"/><br/><sub><b>6. Approvals (HR / Manager)</b> — pending team requests with one-click Approve / Reject (atomic, transactional).</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/07-ai-policy.png" alt="AI policy grounded answer"/><br/><sub><b>7. AI Policy Assistant — grounded</b> — the answer cites its exact source line ("3. Casual Leave · page 1").</sub></td>
<td width="50%"><img src="docs/screenshots/08-ai-policy-idk.png" alt="AI policy I don't know"/><br/><sub><b>8. AI Policy Assistant — honest refusal</b> — an out-of-scope question returns "I don't know" instead of inventing an answer.</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/09-ai-screening.png" alt="AI resume screening"/><br/><sub><b>9. AI Resume Screening</b> — each job requirement matched against the résumé (9/9 supported), every claim backed by a verbatim quote.</sub></td>
<td width="50%"><img src="docs/screenshots/10-rbac-employee.png" alt="RBAC employee view"/><br/><sub><b>10. RBAC in the UI (Employee)</b> — an employee signs in to a limited sidebar: no Employees, Attendance, Approvals or Screening.</sub></td>
</tr>
</table>

## Features

- **Authentication & RBAC** — JWT in an HTTP-only cookie; every request re-validates the
  account from the DB, so deactivated/demoted users lose access immediately. Access is
  enforced **on the server**, not just hidden in the UI.
- **Employees** — add, edit, deactivate (soft), search, filter, paginate, assign managers
  (with self-reference and circular-reporting protection). History is preserved on deactivation.
- **Attendance** — mark present/absent/half-day per employee per day (atomic upsert, no
  duplicates), monthly calendar + summary; unmarked working days are shown separately.
- **Leave** — apply / approve / reject / cancel with a correct, transactional engine:
  dynamic balances, pending reservation, overlap detection, weekend/holiday exclusion,
  mid-year pro-rata, and employee-level write-conflict protection under concurrency.
- **Dashboard** — role-scoped metrics (headcount, today's attendance, pending approvals,
  balances, upcoming holidays) via MongoDB aggregation.
- **AI policy assistant** — answers only from the supplied HR policy, cites the section +
  exact quote, verifies every citation against the document, and says *"I don't know"* otherwise.
- **AI resume screening** — evaluates each resume against the job description requirements,
  quoting the exact supporting line and **rejecting any quote not found in the resume**.
- **Runs without an API key** — all non-AI features work; AI pages clearly show as disabled.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Lucide |
| Backend | Node.js, Express, TypeScript, Mongoose, JWT (HTTP-only cookies), bcryptjs, Zod, Pino |
| Database | MongoDB (single-node replica set for transactions) |
| AI | Pluggable Gemini / OpenAI via `fetch`, structured output validated with Zod |
| Testing | Vitest + Supertest (unit + integration on a real replica set) |
| Tooling | npm workspaces, ESLint, Prettier-compatible style, cross-platform Node scripts |

## Architecture

A **feature-based modular monolith**. Each backend feature is a self-contained module
(`model → routes → controller → service → validation`). Thin controllers, focused services,
centralized error handling and config. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

```
React (Vite) ──REST /api/v1──> Express ──Mongoose──> MongoDB (rs0)
                                  │
                                  └── AI provider (Gemini/OpenAI)  [optional]
```

## Folder structure

```
northwind-hrms/
├── backend/          # Express + TS API (src/modules/*, config, middleware, lib, utils)
├── frontend/         # React + TS app (src/features/*, components/ui, components/layout)
├── data/             # Seed + document fixtures (employees, holidays, policy, JD, resumes)
├── docs/             # Architecture, DB design, API, business rules, AI, testing notes
├── scripts/          # db-replset.mjs, setup.mjs, gen-fixtures.mjs (cross-platform)
└── package.json      # npm workspaces + root scripts
```

## Database design

Collections: `employees` (self-referencing `managerId`, soft deactivation, `leaveVersion`
concurrency field), `attendance` (unique `{employeeId, date}`), `leaverequests` (embedded
status-history audit trail), `holidays` (unique `date`). Full details, indexes and the
reasoning for each in [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md).

## Prerequisites

- **Node.js ≥ 20** (tested on Node 22/26) and npm.
- **MongoDB Community Server ≥ 6** installed locally. The app connects to your MongoDB on
  `127.0.0.1:27017` (database `hrmsportal`) by default. Because the leave engine uses
  transactions, that MongoDB must run in **replica-set mode** — enable it once with the
  data-safe script below (or use the bundled `:27018` replica set, which needs no admin).
- No cloud account, no paid hosting, no Docker required.

## Local setup (3 commands)

```bash
npm install
npm run setup
npm run dev
```

- `npm run setup` creates `backend/.env` (with a generated `JWT_SECRET`), ensures seed
  fixtures exist, checks that the configured MongoDB is reachable and **transaction-capable**
  (and tells you exactly how to enable replica-set mode if it is not — see below), syncs
  indexes, and seeds the data — all **non-destructively** and idempotently.
- First time only, if your `27017` MongoDB is a standalone, enable replica-set mode once (see
  **[Replica-set configuration](#replica-set-configuration)**) so leave transactions work.
- `npm run dev` runs the backend (`:5000`) and frontend (`:5173`) together.

Then open **http://localhost:5173** and log in with a demo account below.

Other root scripts: `npm run build`, `npm run start`, `npm run test`, `npm run lint`,
`npm run typecheck`, `npm run seed`, `npm run db:start|db:stop|db:status`.

## Replica-set configuration

The leave engine uses MongoDB **multi-document transactions**, and MongoDB only allows
transactions on a **replica set**. There are two supported ways to get one — pick either.

### Option A — use your local MongoDB on `27017` (default config)

The default `MONGODB_URI` points at your own MongoDB service, database `hrmsportal`:

```
mongodb://127.0.0.1:27017/hrmsportal
```

A standalone `mongod` cannot run transactions, so enable a **single-node replica set** once.
This is **data-safe and reversible** — it does not delete or move any data; it only adds a
`replication.replSetName` line to `mongod.cfg`, restarts the service, and runs the one-time
`rs.initiate()`. A single-node replica set still behaves like a standalone for ordinary
reads/writes, so other apps on `27017` keep working.

Run this **once**, in an **Administrator** PowerShell (it needs rights to edit the service
config and restart the service):

```powershell
cd C:\Users\ASUS\Desktop\HRMS
powershell -ExecutionPolicy Bypass -File .\scripts\enable-replicaset-27017.ps1
```

The script backs up `mongod.cfg` first and rolls back automatically if the service fails to
restart. To revert later, restore the printed `.hrms-bak-*` backup and `Restart-Service MongoDB`.

### Option B — bundled dedicated replica set on `27018` (no admin needed)

If you cannot (or prefer not to) touch the `27017` service, this project ships a **separate
single-node replica set** (`rs0`) on **port 27018** with its own data directory (`.mongo-rs/`),
which **never touches** your `27017` service. Start it and point the app at it:

```bash
npm run db:start      # finds mongod, launches rs0 on :27018, waits for PRIMARY
# then set in backend/.env:
# MONGODB_URI=mongodb://127.0.0.1:27018/hrmsportal?replicaSet=rs0
```

Stop it with `npm run db:stop`; check it with `npm run db:status`. If `mongod` is not found,
the script prints the exact fix.

> **Optional Docker alternative** (if you prefer not to install MongoDB):
> ```bash
> docker run -d --name hrms-mongo -p 27018:27018 mongo:7 \
>   mongod --replSet rs0 --port 27018 --bind_ip_all
> docker exec hrms-mongo mongosh --port 27018 --eval \
>   "rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27018'}]})"
> ```

## Environment variables

See [`backend/.env.example`](backend/.env.example). Key ones:

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `5000` | Backend port |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/hrmsportal` | Your local MongoDB (needs replica-set mode — see above) |
| `JWT_SECRET` | *(generated by setup)* | Min 16 chars; never commit it |
| `JWT_EXPIRES_IN` | `1d` | Token lifetime |
| `CLIENT_URL` | `http://localhost:5173` | CORS origin |
| `COMPANY_TIMEZONE` | `Asia/Kolkata` | Business-date calculations |
| `AI_PROVIDER` | *(empty)* | `gemini` or `openai`; empty = AI disabled |
| `AI_API_KEY` | *(empty)* | Never exposed to the frontend |
| `AI_MODEL` | *(empty)* | Defaults: `gemini-flash-lite-latest` / `gpt-4o-mini` |

## Seed data

> **Note:** the official assessment data files were **not present** in the workspace, so the
> repo ships **clearly-labelled synthetic fixtures** (40 employees, 2026 holidays, a sample HR
> policy, a job description, and 5 resumes). To screen the **real** documents, drop them into
> `data/` as described in [`data/README.md`](data/README.md) and re-run `npm run seed` — the
> loader prefers real files over the synthetic ones and supports JSON **and** CSV.

Seeding is idempotent and non-destructive: existing employees (matched by `employeeCode`)
are never overwritten, so edits made in the app survive a re-seed.

## Demo credentials

All demo accounts use the password **`Password123!`** (development only):

| Role | Email |
|---|---|
| HR Admin | `hr@northwind.test` |
| Manager | `manager@northwind.test` |
| Employee | `employee@northwind.test` |

The demo manager has direct reports, so the approvals flow is demonstrable out of the box.

## Application URLs

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/v1`
- Health: `http://localhost:5000/api/v1/health`

## API overview

Versioned under `/api/v1`. **No PATCH anywhere** — PUT is used for full updates and for
dedicated state-change endpoints. Full reference in [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md).

```
POST /auth/login · POST /auth/logout · GET /auth/me
GET/POST /employees · GET/PUT /employees/:id · PUT /employees/:id/status · PUT /employees/:id/manager
GET/PUT /profile
GET /attendance · PUT /attendance/:employeeId/:date · GET /attendance/:employeeId/monthly
GET/POST /leave · GET /leave/balance · POST /leave/preview · GET /leave/:id
PUT /leave/:id/approve · PUT /leave/:id/reject · PUT /leave/:id/cancel
GET /dashboard · GET /holidays
GET /ai/status · POST /ai/policy/ask · GET /ai/screening/candidates · POST /ai/screening/evaluate
GET /health
```

Responses use a consistent envelope: `{ success: true, data }` or
`{ success: false, error: { code, message } }`.

## Role → permission matrix

| Capability | HR Admin | Manager | Employee |
|---|:---:|:---:|:---:|
| Company-wide dashboard | ✅ | — | — |
| Team-scoped dashboard | — | ✅ | — |
| Add / edit / deactivate employees | ✅ | — | — |
| Assign managers | ✅ | — | — |
| List employees | ✅ (all) | ✅ (own team) | — |
| View employee record | ✅ (any) | ✅ (self + reports) | ✅ (self) |
| Mark attendance | ✅ | — | — |
| View attendance | ✅ (all) | ✅ (team) | ✅ (self) |
| Apply for leave | ✅ | ✅ | ✅ |
| Approve / reject leave | ✅ (any, not own) | ✅ (reports, not own) | — |
| Cancel own leave | ✅ | ✅ | ✅ |
| Policy assistant | ✅ | ✅ | ✅ |
| Resume screening | ✅ | — | — |
| Edit own role / manager / status | — | — | — |

## Leave business rules

Implemented exactly per the brief; detailed walkthroughs in
[`docs/BUSINESS_RULES.md`](docs/BUSINESS_RULES.md).

- **Casual:** 12/year, accrued **1 per month**, no carry-forward; future months not yet credited.
- **Sick:** 8/year, credited on 1 Jan; **pro-rated** for mid-year joiners (`floor(8 × eligibleMonths / 12)`).
- **Working days** exclude Saturdays, Sundays, and holidays (holidays on weekends are not double-counted).
- **Overlap:** a request cannot overlap another pending/approved request (inclusive check, across both types).
- **Balance:** `available = entitlement − approved − pending`; pending **reserves** balance;
  approval converts reserved→used (no double deduction); reject/cancel release balance; never negative.
- **Mid-year joiners** get pro-rated balances; cross-year ranges are rejected (one request per year).
- **Concurrency:** leave operations run in MongoDB transactions and serialize on the employee
  document (`leaveVersion`), so simultaneous requests can't overdraw or bypass overlap checks.

## AI configuration & disabled behavior

Both AI features **call a real LLM** (Gemini or OpenAI). Deterministic business logic is kept
separate from LLM calls (requirement extraction and all citation/quote verification are plain
rules). See [`docs/AI_INTEGRATION.md`](docs/AI_INTEGRATION.md).

- **No key configured (default):** the app boots and every non-AI feature works. `GET /ai/status`
  returns `{enabled:false}`, AI pages show a clear "disabled" banner, and AI endpoints return `503`.
- **Key configured:** real provider calls with a request timeout, response-schema validation,
  bounded input/output, and rate limiting. The policy assistant answers only from the policy and
  verifies citations; screening quotes are verified against the resume (fabrications are dropped).

## Testing

```bash
npm test          # all backend tests (unit + integration)
```

- **Unit** (pure, no DB): leave entitlement/pro-rata, working-day/holiday/weekend rules, AI grounding.
- **Integration** (real replica set): RBAC/IDOR, deactivated sessions, manager scoping, and
  **concurrency** (no balance overdraw, overlap under race, consistent status transitions),
  attendance duplicate prevention, AI-disabled behavior.

**54 tests pass** at the time of writing (see [`docs/TESTING.md`](docs/TESTING.md)). Integration
tests use a separate `_test` database on the dev replica set and never touch development data.

## Assumptions & decisions

Where the brief was silent, these were decided and documented (also in `docs/BUSINESS_RULES.md`):

- **Date model:** date-only business fields stored as **UTC midnight**; all weekend/holiday math
  is UTC (deterministic). The company timezone (default `Asia/Kolkata`) only decides "today".
- **Casual accrual** is derived from joining date + current month (no cron job needed); future
  months are not credited, so employees can't consume uncredited entitlement.
- **Sick pro-rata** counts the joining month as eligible and floors to whole days; no carry-forward.
- **Cancellation:** pending requests cancel freely; approved requests can be cancelled only
  **before they start**.
- **Self-review** is blocked for everyone (HR included) — no one approves their own leave.
- **Cross-year** leave requests are rejected; submit one request per calendar year.
- **Leave is counted in whole working days** (half-day exists for attendance, not leave).

## Known limitations

- This is a locally-runnable assessment project, **not production-certified**. Cookies are
  `Secure` only under HTTPS; CSRF protection relies on `SameSite=Lax` + same-origin (add tokens
  for a cross-site deployment).
- The synthetic policy/JD/resumes are placeholders; replace with the real documents to screen them.
- The policy assistant grounds citations in the document, which greatly reduces but does not
  fully eliminate LLM paraphrase errors (see `docs/AI_INTEGRATION.md`).
- No email notifications, payroll, or performance modules (out of scope per the brief).
