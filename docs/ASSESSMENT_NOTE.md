# Assessment Note — Northwind HRMS

A concise one-pager covering the four points Antino asks for. (Submission items like the
screen recording and demo logins are in the README.)

---

## 1. Decisions made where the brief was unclear

- **Supplied data files were missing** from the workspace, so I built **clearly-labelled
  synthetic fixtures** (40 employees, 2026 holidays, a sample HR policy, a JD, 5 resumes) and a
  seed loader that **prefers real files** (JSON/CSV) the moment they are dropped into `data/`.
  Nothing is presented as official company data.
- **Database:** the app uses the local MongoDB on **`127.0.0.1:27017`**, database **`hrmsportal`**,
  with one collection per entity (`employees`, `attendances`, `leaverequests`, `holidays`).
  Transactions need a replica set, so `scripts/enable-replicaset-27017.ps1` turns that service
  into a **single-node replica set** once — a **data-safe, reversible** change (config backup +
  auto-rollback). Teams that can't touch the service instead run a **bundled dedicated** `mongod`
  on **port 27018** (`npm run db:start`). Automated **tests** always use the 27018 instance with an
  isolated `hrmsportal_test` DB, so they never touch real data and need no admin rights.
- **Date model:** date-only fields are stored as **UTC midnight**; weekend/holiday math is UTC
  and deterministic. The company timezone (`Asia/Kolkata`) is used only to determine "today".
- **Leave specifics** the brief left open: casual accrual derived from joining date + current
  month (no cron, no future-month credit); sick pro-rata = `floor(8 × eligibleMonths/12)` with
  the joining month counted; cross-year requests rejected; approved leave cancellable only before
  it starts; **self-approval blocked for everyone**, HR included. All are documented in
  `docs/BUSINESS_RULES.md`.

## 2. AI tools used and for what

- **Claude (Anthropic) via Claude Code** — the primary tool. Used to scaffold the monorepo,
  write the backend modules and the leave engine, build the React frontend, write the test
  suites, run the tests/typechecks/builds, and draft this documentation. Every file was
  generated, then run and verified locally (seed, API smoke tests via curl, `npm test`, `tsc`,
  `vite build`).
- No AI framework / vector DB was used for the app's own AI features — the policy assistant and
  resume screening call a real LLM (Gemini/OpenAI) directly, with deterministic verification
  layered on top.

## 3. Two genuine mistakes the AI made, and how they were caught

Both are real issues hit during this build (not hypothetical):

1. **Duplicate MongoDB index → seed crash.** The `Holiday` schema declared `date` as both a
   field-level `unique: true` **and** a separate `schema.index({ date: 1 })`. `Mongoose.syncIndexes()`
   threw `IndexKeySpecsConflict (code 86)` and `npm run seed` failed. **Caught** by actually
   running the seed. **Fixed** by removing the redundant explicit index (the unique index already
   covers the range scans).
2. **`toJSON` transform didn't type-check.** The first version of the model `toJSON` transforms
   assigned `ret.id` and `delete ret._id` against Mongoose's strict `ret` type, producing
   `TS2339`/`TS2790` errors across four models. **Caught** by `tsc --noEmit`. **Fixed** by
   extracting one shared, correctly-typed `toJSONOptions()` helper used by every schema.

> _Prabhat: if you spot further issues while reviewing, add them here in your own words._

## 4. What I'd do with one more week

- Replace the synthetic documents with the real ones and run the full AI evaluation set
  (7 answerable + 3 unanswerable policy questions; all 5 resumes).
- Add CSRF tokens and tighten cookie/CORS settings for a real deployment; add refresh-token
  rotation.
- Add a notifications layer (email/in-app) for leave approvals, and an attendance bulk-mark flow.
- Expand automated coverage: more leave edge cases, a Playwright end-to-end suite, and an
  authorized real-provider AI smoke test in CI.
- Add observability (request tracing, metrics) and run `explain()` on the hot aggregation queries
  to confirm index usage under realistic data volumes.
