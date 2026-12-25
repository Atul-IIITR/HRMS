# End-to-End Test Report — Northwind Labs HRMS Portal

**Project:** AI-Powered HRMS Portal (MERN + TypeScript)
**Test type:** Manual + automated end-to-end walkthrough of every core flow
**Environment:** Local — Backend `http://localhost:5000`, Frontend `http://localhost:5173`, MongoDB `mongodb://127.0.0.1:27017/hrmsportal` (single-node replica set, transactions enabled)
**AI provider:** Google Gemini (`gemini-flash-lite-latest`), live
**Result:** **17 / 17 API steps passed** · all UI flows verified in the browser

---

## 1. How this was tested

Two complementary layers, so the evidence is both machine-verifiable and visual:

1. **Automated API walkthrough** — a script drives the real running backend through the full journey (auth → RBAC → employees → leave apply/approve → both AI features → logout), asserting the HTTP status and inspecting every response body. This is the reproducible, objective proof.
2. **Browser walkthrough** — the same journey performed through the React UI, with a screenshot captured at each step (Section 4), the way a QA engineer demos a feature.

Both layers run against the **same live database and live Gemini key** — nothing is mocked.

### Reproduce the API walkthrough

```bash
# 1. Start the stack (MongoDB must be running as a replica set — see README)
npm run dev

# 2. In another terminal, confirm health
curl http://localhost:5000/api/v1/health
```

Seeded demo logins (all use password `Password123!`):

| Role      | Email                     |
|-----------|---------------------------|
| HR Admin  | `hr@northwind.test`       |
| Manager   | `manager@northwind.test`  |
| Employee  | `employee@northwind.test` |

---

## 2. Results summary

| #  | Step                                                        | Method & endpoint                 | Expected | Actual | Result |
|----|-------------------------------------------------------------|-----------------------------------|----------|--------|--------|
| 1  | Health check (DB + AI status)                               | `GET /health`                     | 200      | 200    | ✅ PASS |
| 2  | Login as HR Admin (email + password vs DB)                  | `POST /auth/login`                | 200      | 200    | ✅ PASS |
| 3  | Session restored from httpOnly cookie                       | `GET /auth/me`                    | 200      | 200    | ✅ PASS |
| 4  | Dashboard summary (role-aware)                              | `GET /dashboard`                  | 200      | 200    | ✅ PASS |
| 5  | List employees (paginated)                                  | `GET /employees`                  | 200      | 200    | ✅ PASS |
| 6  | Dropdown options (departments / roles / managers)           | `GET /employees/meta/options`     | 200      | 200    | ✅ PASS |
| 7  | Create employee (password hashed with bcrypt)               | `POST /employees`                 | 201      | 201    | ✅ PASS |
| 8  | Login as Employee                                           | `POST /auth/login`                | 200      | 200    | ✅ PASS |
| 9  | Leave balance (computed by aggregation, not a counter)      | `GET /leave/balance`              | 200      | 200    | ✅ PASS |
| 10 | Apply for leave                                             | `POST /leave`                     | 201      | 201    | ✅ PASS |
| 11 | **RBAC:** Employee blocked from HR-only endpoint            | `GET /employees/meta/options`     | 403      | 403    | ✅ PASS |
| 12 | Approve leave as HR (atomic, transactional)                 | `PUT /leave/:id/approve`          | 200      | 200    | ✅ PASS |
| 13 | AI Policy Q&A — answerable, grounded with citation          | `POST /ai/policy/ask`             | 200      | 200    | ✅ PASS |
| 14 | AI Policy Q&A — out of scope → honest "I don't know"        | `POST /ai/policy/ask`             | 200      | 200    | ✅ PASS |
| 15 | AI Resume Screening — candidate + job requirement list      | `GET /ai/screening/candidates`    | 200      | 200    | ✅ PASS |
| 16 | AI Resume Screening — evaluate, each claim backed by quote  | `POST /ai/screening/evaluate`     | 200      | 200    | ✅ PASS |
| 17 | Logout (cookie cleared)                                     | `POST /auth/logout`               | 200      | 200    | ✅ PASS |

---

## 3. Evidence (real responses from the live run)

### 3.1 Health — DB transactions + AI are live

```json
GET /api/v1/health  →  200
{
  "status": "ok",
  "database": { "state": "connected", "transactions": true },
  "ai": { "enabled": true, "provider": "gemini", "model": "gemini-flash-lite-latest" }
}
```
> `transactions: true` confirms MongoDB is running as a replica set, so multi-document leave approvals are atomic.

### 3.2 Authentication — credentials checked against the DB, bcrypt in use

```json
POST /api/v1/auth/login   { "email": "hr@northwind.test", "password": "Password123!" }  →  200
{ "user": { "employeeCode": "EMP001", "email": "hr@northwind.test",
            "firstName": "Priya", "role": "HR_ADMIN" } }
```
- The password is **never** stored in plain text — it is hashed with **bcrypt** (`passwordHash`, `select: false`, stripped from every JSON response).
- A wrong email **or** wrong password returns the same generic `INVALID_CREDENTIALS` message, so the API does not leak which accounts exist.
- The JWT is set as an **httpOnly cookie**, so `GET /auth/me` restores the session on refresh (step 3).

### 3.3 Role-Based Access Control — enforced on the server

```json
GET /api/v1/employees/meta/options   (as EMPLOYEE)  →  403
{ "error": { "code": "FORBIDDEN",
             "message": "You do not have permission to perform this action." } }
```
> The exact same endpoint returned **200** for the HR Admin (step 6). Authorization is checked in middleware on the server — it is not merely hidden in the UI.

### 3.4 Leave — apply then approve (atomic state transition)

```json
POST /api/v1/leave   (as EMPLOYEE)  →  201    status: "PENDING"
PUT  /api/v1/leave/:id/approve   (as HR)  →  200
{ "status": "APPROVED", "reviewedBy": "…EMP001", "reviewRemarks": "Approved via E2E test" }
```
The approval runs inside a MongoDB transaction and is guarded by a conditional update
(`findOneAndUpdate({ _id, status: 'PENDING' }, …)`), so two reviewers approving at once
cannot double-apply the change. Business rules were also observed firing correctly during
testing — an overlapping-date request returned **409 Conflict**, and a request beyond the
accrued balance returned **400 `INSUFFICIENT_LEAVE_BALANCE`**.

### 3.5 AI Feature 1 — Policy Q&A (grounded, no hallucination)

**Answerable question** — the model answers *and* cites the exact source line:

```json
POST /ai/policy/ask   { "question": "How many casual leave days do employees get per year?" }  →  200
{
  "answer": "Every employee is entitled to 12 days of casual leave per calendar year.",
  "sources": [{ "section": "3. Casual Leave", "page": 1,
                "evidence": "Every employee is entitled to 12 days of casual leave per calendar year." }],
  "fileName": "hr-policy.md",
  "grounded": true
}
```

**Out-of-scope question** — the model refuses to invent an answer:

```json
POST /ai/policy/ask   { "question": "What is the stock price of the company today?" }  →  200
{ "answer": "I don't know", "sources": [], "grounded": false }
```
> Every citation is verified as an **exact substring** of the source policy document before it is trusted (`grounded` flag). If the quote cannot be found in the source, the claim is rejected — this is how fabrication is prevented.

### 3.6 AI Feature 2 — Resume Screening (claim-by-claim, with proof)

```json
POST /ai/screening/evaluate   { "candidateId": "resume-1-ananya-rao.md" }  →  200
{
  "candidateName": "Ananya Rao",
  "requirements": [
    { "requirement": "2+ years of professional experience building web applications",
      "supported": true,
      "evidence": "Full-stack developer with 4 years of professional experience building web applications end to end." },
    { "requirement": "Strong proficiency in JavaScript and TypeScript",
      "supported": true,
      "evidence": "JavaScript, TypeScript, React.js, Node.js, Express.js, MongoDB, REST APIs, Git, Jest" }
    /* …9 requirements in total, each marked supported/unsupported with a verbatim quote… */
  ]
}
```
> Each job requirement is matched against the résumé and marked supported/unsupported, with a
> **verbatim quote** from the résumé as evidence. Unsupported claims are not fabricated into matches.

---

## 4. Browser walkthrough (UI screenshots)

The same journey, performed through the React UI.

| Step | What it shows | Screenshot |
|------|---------------|------------|
| Login | Role quick-select dropdown + password show/hide (eye) toggle | ![Login](screenshots/01-login.png) |
| Dashboard (HR) | Role-aware dashboard: headcount, attendance, pending approvals | ![Dashboard](screenshots/02-dashboard-hr.png) |
| Employees | Paginated employee directory | ![Employees](screenshots/03-employees-list.png) |
| Add employee | Create form with role dropdown | ![Create employee](screenshots/04-employee-create.png) |
| Apply leave | Employee submits a leave request | ![Apply leave](screenshots/05-leave-apply.png) |
| Approvals | HR/Manager approves a pending request | ![Approve leave](screenshots/06-leave-approve.png) |
| AI — Policy Q&A | Grounded answer with a cited source | ![Policy answer](screenshots/07-ai-policy.png) |
| AI — honest refusal | Out-of-scope question → "I don't know" | ![I don't know](screenshots/08-ai-policy-idk.png) |
| AI — Resume screening | Requirement-by-requirement match with evidence | ![Screening](screenshots/09-ai-screening.png) |
| RBAC (UI) | Employee login sees only permitted menu items | ![Employee view](screenshots/10-rbac-employee.png) |

---

## 5. Conclusion

Every core capability of the portal was exercised against a live backend, a real MongoDB
replica set, and the live Gemini API:

- **Auth & sessions** — DB-backed login, bcrypt hashing, httpOnly-cookie JWT, safe generic errors.
- **RBAC** — enforced server-side; a lower-privilege user is rejected with `403` on the same endpoint an admin can use.
- **Employees** — list, dropdown metadata, and create (with hashed password) all work.
- **Leave** — apply → approve runs as an atomic, transactional, concurrency-safe state machine, and business rules (balance, overlap) are enforced.
- **AI** — both features are **grounded**: citations are verified against the source, and the system answers *"I don't know"* rather than hallucinating.

All 17 automated API steps passed, and each flow was confirmed in the UI.
