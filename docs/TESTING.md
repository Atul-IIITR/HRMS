# Testing

```bash
npm test            # from repo root (runs the backend Vitest suite)
```

**Latest run: 54 tests passing across 7 files** (2 unit files for leave rules, 1 unit file for
working-day math, 1 unit file for AI grounding, 3 integration files). Run it yourself to confirm.

## How tests are isolated

- `tests/setup/test-env.ts` points the app at a **separate database** —
  `hrmsportal_test` on the **bundled ephemeral replica set (`:27018`)**, not your real
  `hrmsportal` data on `:27017` (`TEST_MONGODB_URI` overrides). Development data is never touched,
  and tests need **no admin rights**.
- Integration suites `clearDb()` in `beforeEach`, so each test starts clean.
- Unit tests are **pure** (no DB, no real clock) and run anywhere — these cover the core leave rules.
- Integration tests require a replica set; **`npm test` starts the bundled one automatically**
  (via the `pretest` hook → `npm run db:start`). They drive the real Express app through
  **Supertest** with cookie-carrying agents.

## What each suite verifies (and which rule it protects)

### `tests/unit/leave-engine.test.ts` — the mandatory leave rules
Casual monthly accrual & annual cap, no future-month credit, mid-year accrual, annual reset;
sick full vs pro-rata vs zero; `computeAvailable` never negative; inclusive overlap; range
validation (reversed/cross-year/before-joining).

### `tests/unit/working-days.test.ts`
5-day week, weekend exclusion, weekday-holiday exclusion, **holiday-on-weekend not double-counted**,
weekend-only → 0, single day; month-elapsed math.

### `tests/unit/ai-grounding.test.ts`
`evidenceIsGrounded` accepts exact quotes (whitespace-insensitive), **rejects fabricated quotes**
and too-short snippets; deterministic requirement extraction from a JD.

### `tests/integration/auth-rbac.test.ts` — access control is server-enforced
Deactivated login blocked; **existing session denied after deactivation**; employee can't read
another's record (IDOR); employee can't change own role (admin endpoint 403 + profile strips
role); manager can't approve another team's leave; manager can't approve own leave; unauthenticated
blocked; generic invalid-credentials (no user-enumeration).

### `tests/integration/leave-lifecycle.test.ts` — balance correctness
Pending reserves → reject restores; **approval doesn't double-deduct**; owner cancel restores;
rejected request doesn't block a new overlapping one; zero-working-day rejected.

### `tests/integration/leave-concurrency.test.ts` — the hard part
Requires transactions. Concurrent applies **can't overdraw** balance; two identical overlapping
requests → exactly one wins; concurrent approve/reject → exactly one transition applies.

### `tests/integration/attendance-and-ai.test.ts`
Duplicate attendance prevented (upsert keeps one record); employee can't mark attendance;
AI reports disabled; policy ask returns `503`; screening restricted to HR.

## Manual verification (all three roles)

1. `npm run setup && npm run dev`, open `http://localhost:5173`.
2. **Employee** (`employee@northwind.test`): see balances; apply leave across 21–28 Dec 2026 →
   preview shows **5** working days; submit; try to open another employee's record → blocked.
3. **Manager** (`manager@northwind.test`): Approvals → approve the request; confirm the employee's
   `used` went up by 5 and `available` down by 5 (no double deduction).
4. **HR** (`hr@northwind.test`): add/deactivate an employee (history stays), mark attendance,
   view the company dashboard.
5. **Unauthorized checks:** log in as the employee and hit `GET /api/v1/employees` (expect `403`),
   or request another employee's id (expect `403`).

## AI verification

- **Disabled (default):** `curl http://localhost:5000/api/v1/ai/status` → `enabled:false`;
  the policy/screening pages show the disabled banner.
- **Enabled:** set `AI_PROVIDER` + `AI_API_KEY` in `backend/.env`, restart, then ask the policy
  assistant the 7 answerable + 3 unanswerable questions (the 3 should return "I don't know"), and
  evaluate the 5 resumes (quotes shown must be verifiable against the resume text).

## Notes

- Tests run serially (`fileParallelism:false`) because integration suites share a DB.
- Automated AI tests mock the provider for determinism; run a separate real-provider smoke test
  when an authorized key is available.
