# Application Flow (Hinglish)

Ye doc har important interaction ko **frontend se backend se database tak** trace karta hai —
taaki interview mein aap confidently bata sako "button dabane ke baad kya hota hai". Har flow
13-step format mein hai jahan relevant ho. Actual file paths aur function names diye hain.

---

## 0. Application startup

**Backend** (`backend/src/server.ts`):
1. `connectDatabase()` → Mongoose `mongoose.connect(env.MONGODB_URI)`; phir `hello` command se
   **transaction support detect** (`areTransactionsEnabled()`). Replica set na mile to warning.
2. `createApp()` (`app.ts`) → helmet, cors, json parser, cookie-parser, pino-http, `/api/v1` routes,
   notFound + errorHandler.
3. `app.listen(PORT)`. Graceful shutdown SIGINT/SIGTERM pe.

**Frontend** (`frontend/src/main.tsx`): `QueryClientProvider` → `ToastProvider` → `BrowserRouter`
→ `AuthProvider` → `App`. `AuthProvider` mount pe `GET /auth/me` maarta hai; agar 200 to user set,
warna login screen.

---

## 1. Login

1. **Screen:** `LoginPage` — email, password, 3 demo buttons.
2. **Click "Sign in":** `react-hook-form` + Zod validate karta hai (`schema`).
3. **Component:** `LoginPage` ka `onSubmit`.
4. **Hook/function:** `useAuth().login(email, password)` (`AuthContext.tsx`).
5. **API call:** `POST /api/v1/auth/login` (axios, `withCredentials`).
6. **Middleware:** `loginLimiter` (rate limit) → `validate(loginSchema)`.
7. **Controller:** `auth.controller#login`.
8. **Service:** `auth.service#login` — `Employee.findOne({email}).select('+passwordHash')`,
   `isActive` check, `bcrypt.compare`.
9. **Model:** `Employee`.
10. **DB:** indexed `email` lookup.
11. **Response:** `Set-Cookie: nw_token=<JWT>` (HTTP-only) + `{ user }`.
12. **Frontend update:** `queryClient.setQueryData(['me'], user)`, phir `navigate('/')`.
13. **Fail:** 401 `INVALID_CREDENTIALS` → inline red error. Deactivated → 403.

```mermaid
sequenceDiagram
  participant U as User
  participant FE as LoginPage
  participant API as Express
  participant S as auth.service
  participant DB as MongoDB
  U->>FE: email + password → Sign in
  FE->>API: POST /auth/login (cookie creds)
  API->>API: loginLimiter + validate(zod)
  API->>S: login(input)
  S->>DB: findOne(email).select(+passwordHash)
  DB-->>S: employee
  S->>S: bcrypt.compare + isActive
  S-->>API: { token, user }
  API-->>FE: Set-Cookie nw_token + { user }
  FE->>FE: setQueryData(['me']) → navigate('/')
```

## 2. Authentication on every protected request

Har protected request pe `authenticate` middleware: cookie se JWT → `verifyAuthToken` →
`Employee.findById(sub)` **DB se fresh** → `isActive` false ya account gayab → 401
(`ACCOUNT_DEACTIVATED`). Isliye deactivate karte hi purana session bhi turant block.

## 3. Role-based navigation

`AppLayout` sidebar `NAV_ITEMS` ko `item.roles.includes(user.role)` se filter karta hai.
Ye sirf UX hai — asli enforcement server pe (`authorize` + service ownership).

## 4. Dashboard loading

1. `DashboardPage` → `useQuery(['dashboard'])` → `GET /dashboard`.
2. `authenticate` → `dashboard.service#getDashboard(actor)`.
3. Role ke hisaab se alag aggregation: HR (headcount, today attendance `$group`, pending count,
   recent leave), Manager (team-scoped), Employee (balances + holidays + month summary).
4. UI `data.role` dekh ke `HrView/ManagerView/EmployeeView` render karta hai.

## 5. Employee creation (HR)

1. **Screen:** `EmployeesPage` → "Add employee" → `EmployeeFormModal`.
2. **Submit:** Zod `createSchema` validate.
3. **Hook:** `useCreateEmployee()` mutation.
4. **API:** `POST /employees`.
5. **Middleware:** `authenticate` → `authorize(HR_ADMIN)` → `validate(createEmployeeSchema)`.
6. **Controller/Service:** `employee.controller#create` → `employee.service#createEmployee` —
   manager eligibility check, `bcrypt.hash(password)`, `Employee.create(...)`.
7. **DB:** insert; unique `employeeCode`/`email` enforce; `11000` → `409 DUPLICATE_EMPLOYEE`.
8. **Frontend:** success toast; `invalidateQueries(['employees'])` → list refresh.
9. **Fail:** validation → field errors; duplicate → toast.

## 6. Manager assignment

`EmployeeDetailPage` → select manager → `useAssignManager` → `PUT /employees/:id/manager` →
`assignManager`: eligibility + `SELF_MANAGER` + `assertNoCircularReporting` (chain upar walk) →
save. Circular hua to `400 CIRCULAR_MANAGER`.

## 7. Employee search

`EmployeesPage` search box → `useDebounce(400ms)` → `useEmployees({search})` →
`GET /employees?search=` → `listEmployees` **escaped regex** (`escapeRegExp`) `$or` on
name/email/code. Manager role ho to `managerId=self` forced (team only).

## 8. Attendance marking (HR)

1. `AttendancePage` daily table → status button click.
2. `useMarkAttendance` → `PUT /attendance/:employeeId/:date { status }`.
3. `authorize(HR_ADMIN)` → `markAttendance`: future-date / before-joining / inactive checks →
   `Attendance.findOneAndUpdate({employeeId,date}, {status,markedBy}, {upsert:true})` — **atomic
   upsert** on unique index, duplicate impossible.
4. Invalidate `['attendance']` + `['dashboard']`.

## 9. Monthly attendance

`GET /attendance/:employeeId/monthly?year&month` → `getMonthly` ownership check → month ke har
din ko classify (WORKING/WEEKEND/HOLIDAY/PRE_JOINING/FUTURE), marked status map karo, summary
banao. UI `MonthlyCalendar` 7-column grid render karta hai; unmarked working days alag dikhte hain.

## 10. Leave application (sabse important)

1. **Screen:** `LeavePage` → "Apply for leave" → `ApplyLeaveModal`.
2. **Dates/type change:** `useEffect` → `previewLeave()` → `POST /leave/preview` → live working-day
   count + projected balance dikhta hai.
3. **Submit:** `useApplyLeave` → `POST /leave`.
4. **Middleware:** `authenticate` → `validate(applyLeaveSchema)`.
5. **Service:** `leave.service#applyLeave`:
   - `validateLeaveRange` (range/cross-year/joining).
   - `getHolidayKeySet` + `countWorkingDays` → `totalDays`; 0 hua to `ZERO_WORKING_DAYS`.
   - `withTransaction`: `$inc leaveVersion` (serialize) → overlap check → `computeBalances` →
     balance check → `LeaveRequest.create` (PENDING + initial statusHistory).
6. **DB:** transaction commit.
7. **Response:** `201 { leave }`.
8. **Frontend:** toast; invalidate `['leave']`+`['dashboard']` → balance & history refresh.
9. **Fail:** `OVERLAPPING_LEAVE (409)`, `INSUFFICIENT_LEAVE_BALANCE (400)` → toast.

```mermaid
sequenceDiagram
  participant FE as ApplyLeaveModal
  participant API as Express
  participant S as leave.service
  participant TX as withTransaction
  participant DB as MongoDB (rs0)
  FE->>API: POST /leave { type, dates, reason }
  API->>S: applyLeave(actor, input)
  S->>S: validateRange + countWorkingDays (holidays)
  S->>TX: run(session)
  TX->>DB: $inc employee.leaveVersion  (serialize)
  TX->>DB: find overlapping active requests
  TX->>DB: aggregate balances (entitlement-used-pending)
  alt within balance & no overlap
    TX->>DB: insert LeaveRequest(PENDING)
    DB-->>FE: 201 { leave }
  else conflict
    DB-->>FE: 409 OVERLAPPING_LEAVE / 400 INSUFFICIENT_BALANCE
  end
```

## 11. Leave approval / rejection (Manager/HR)

`ApprovalsPage` → approve/reject → `useReviewLeave().approve|reject` →
`PUT /leave/:id/approve|reject` → `authorize(HR,MANAGER)` → `assertCanReview` (self block +
manager-report check) → `transition(PENDING→APPROVED/REJECTED)` **conditional update** +
`$inc leaveVersion`. Do log ek saath karein to ek ko `409 STALE_LEAVE_STATE`. Balance dynamic
hai isliye approval pe double deduction nahi.

## 12. Leave cancellation

`LeavePage` Cancel → `ConfirmDialog` → `PUT /leave/:id/cancel` → `cancelLeave`: owner/HR check;
PENDING anytime, APPROVED sirf start se pehle (`CANCEL_WINDOW_CLOSED`); transition →
days release ho jaate hain.

## 13. Policy assistant

`PolicyAssistantPage` → question submit → `POST /ai/policy/ask` → `askPolicy`: provider null ho to
`503 AI_DISABLED`; warna policy load → prompt → LLM JSON → Zod validate → **har citation verify**
(`evidenceIsGrounded`) → unverifiable drop → kuch na bache to "I don't know". UI answer + section +
exact quote dikhata hai.

## 14. Resume screening

`ScreeningPage` → candidates list (deterministic, bina AI) → "Evaluate" → `POST /ai/screening/evaluate`
→ `evaluateCandidate`: requirements (rule-based) + resume text → LLM per-requirement judgment →
hamari canonical list pe map → **quote verify**; fabricated quote → not-supported. UI matrix.

## 15. Logout

Topbar Logout → `useAuth().logout()` → `POST /auth/logout` (cookie clear) →
`queryClient.clear()` → `ProtectedRoute` user null dekh ke `/login` pe bhej deta hai.
