# API Documentation

Base URL: `/api/v1`. Auth via an **HTTP-only cookie** (`nw_token`) set on login.
**No PATCH** anywhere. Envelope: `{ success:true, data }` or `{ success:false, error:{ code, message } }`.
List endpoints add `meta: { page, limit, total, pages }`.

Common status codes: `200` ok · `201` created · `400` validation · `401` unauthenticated ·
`403` forbidden · `404` not found · `409` conflict · `429` rate-limited · `503` service unavailable.

---

## Auth — `modules/auth`

### POST `/auth/login`
- **Roles:** public (rate-limited 10/15min). **Body:** `{ email, password }`.
- **200** → `{ user }` and sets `nw_token` cookie. **401** `INVALID_CREDENTIALS` (generic).
- Middleware: `loginLimiter`, `validate`. Controller `auth.controller#login` → service
  `auth.service#login` → `Employee.findOne(...).select('+passwordHash')` + `bcrypt.compare`.

### POST `/auth/logout`
- Clears the cookie. **200** `{ message }`.

### GET `/auth/me`
- **Roles:** any authenticated. Returns the DB-fresh `{ user }`. Middleware: `authenticate`.

## Employees — `modules/employees`

### GET `/employees`
- **Roles:** HR_ADMIN (all), MANAGER (own team only, forced `managerId=self`).
- **Query:** `page, limit, search, department, role, managerId, isActive`.
- Service `listEmployees` — escaped-regex search, projection, pagination, batched manager lookup.
- **200** → `{ employees: [...] }`, `meta`.

### POST `/employees`
- **Roles:** HR_ADMIN. **Body:** `employeeCode, firstName, lastName, email, password, role,
  department, designation, joiningDate, managerId?`.
- **201** `{ employee }`. **409** `DUPLICATE_EMPLOYEE`. Service hashes password, validates manager.

### GET `/employees/:id`
- **Roles:** HR (any), MANAGER (self + direct reports), EMPLOYEE (self). Ownership in `getEmployeeById`.
- **403** if out of scope. **404** `EMPLOYEE_NOT_FOUND`.

### PUT `/employees/:id` (full update)
- **Roles:** HR_ADMIN. **Body (complete editable rep):** `firstName, lastName, email, role,
  department, designation, joiningDate`. Manager & status are **separate** endpoints.
- **200** `{ employee }`. **409** `DUPLICATE_EMAIL`.

### PUT `/employees/:id/status`  (state change)
- **Roles:** HR_ADMIN. **Body:** `{ isActive }`. Soft (de)activation; `400 SELF_DEACTIVATION`
  if acting on self. History preserved.

### PUT `/employees/:id/manager`  (state change)
- **Roles:** HR_ADMIN. **Body:** `{ managerId | null }`. Validates eligibility, blocks
  `SELF_MANAGER` and `CIRCULAR_MANAGER`.

### GET `/employees/meta/options`
- **Roles:** HR_ADMIN. Returns `{ departments, designations, roles, managers }` built from live data.

## Profile — `modules/employees` (profileRouter)

### GET `/profile` · PUT `/profile`
- **Roles:** any authenticated (own record). PUT body is **only** `{ firstName, lastName }` —
  role/manager/status are not editable here (mass-assignment safe).

## Attendance — `modules/attendance`

### GET `/attendance?date=YYYY-MM-DD`
- **Roles:** HR (all active), MANAGER (team). Returns `{ date, rows:[{employeeId,name,status,...}] }`.

### PUT `/attendance/:employeeId/:date`  (state change)
- **Roles:** HR_ADMIN. **Body:** `{ status: PRESENT|ABSENT|HALF_DAY }`. Atomic upsert on the
  unique `{employeeId,date}` index. `400 FUTURE_DATE` / `BEFORE_JOINING_DATE` / `EMPLOYEE_INACTIVE`.

### GET `/attendance/:employeeId/monthly?year&month`
- **Roles:** HR (any), MANAGER (report/self), EMPLOYEE (self). Returns a calendar `days[]`
  (each tagged WORKING/WEEKEND/HOLIDAY/PRE_JOINING/FUTURE) + `summary`.

## Leave — `modules/leave`  (see docs/BUSINESS_RULES.md)

### GET `/leave?view=mine|approvals&status&leaveType&year&page`
- `view=mine` → own requests. `view=approvals` → MANAGER (reports) / HR (all); EMPLOYEE `403`.

### POST `/leave`
- **Body:** `{ leaveType, startDate, endDate, reason }`. Transactional apply: overlap + balance
  checks, pending reserves balance. **201** `{ leave }`. Errors: `OVERLAPPING_LEAVE (409)`,
  `INSUFFICIENT_LEAVE_BALANCE (400)`, `ZERO_WORKING_DAYS (400)`, `CROSS_YEAR_RANGE`, etc.

### GET `/leave/balance?year`
- Returns `{ year, balances:[{leaveType, entitlement, used, reserved, available}] }` (dynamic).

### POST `/leave/preview`
- **Body:** `{ leaveType, startDate, endDate }`. Returns working-day count + projected balance
  (no persistence) — used by the apply form's live preview.

### GET `/leave/:id`
- Ownership-scoped single read.

### PUT `/leave/:id/approve` · `/reject`  (state change)
- **Roles:** HR_ADMIN / MANAGER. Not your own (`SELF_REVIEW`), manager only own reports
  (`NOT_YOUR_REPORT`). Conditional transition → `409 STALE_LEAVE_STATE` if already changed.

### PUT `/leave/:id/cancel`  (state change)
- Owner or HR. PENDING anytime; APPROVED only before start (`CANCEL_WINDOW_CLOSED`).

## Dashboard — `modules/dashboard`

### GET `/dashboard`
- Role-shaped payload (HR / Manager / Employee) via aggregation. Same auth/ownership rules as
  underlying records.

## Holidays — `modules/holidays`

### GET `/holidays?year`
- Any authenticated. Returns `{ holidays:[{id,name,date}] }` sorted ascending.

## AI — `modules/ai`

### GET `/ai/status`
- Any authenticated. `{ enabled, provider, model }`. Always available.

### GET `/ai/policy/suggestions`
- Any authenticated. Deterministic suggestions from policy headings (no LLM). `503` if policy missing.

### POST `/ai/policy/ask`
- Any authenticated (AI rate-limited). **Body:** `{ question }`. Real LLM; returns
  `{ answer, sources:[{section,page,evidence}], fileName, grounded }`. `503 AI_DISABLED` if no key.

### GET `/ai/screening/candidates`
- **Roles:** HR_ADMIN. Deterministic: `{ jobDescription:{requirements,preview}, candidates[] }`.
  `503` if JD missing (no LLM needed).

### POST `/ai/screening/evaluate`
- **Roles:** HR_ADMIN (AI rate-limited). **Body:** `{ candidateId }`. Real LLM; returns per-
  requirement `{ supported, evidence, ... }` with fabricated quotes rejected. `503 AI_DISABLED`.

## Health — `modules/health`

### GET `/health`
- Public. `{ status, uptimeSeconds, database:{state,transactions}, ai, timestamp }`.
