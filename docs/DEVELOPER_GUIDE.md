# Developer Guide (Hinglish)

Ye aapke liye personal codebase walkthrough hai — interview se pehle padh lena. Focus actual
engineering decisions pe hai, trivial boilerplate pe nahi.

---

## Folder map

```
backend/src/
  config/      env.ts (Zod-validated config), database.ts (connect + txn detect), paths.ts (data dir)
  constants/   roles, leave-rules, attendance  (single source of truth)
  lib/         logger (pino), api-error, jwt, transaction (withTransaction)
  middleware/  authenticate, authorize, validate, error-handler, rate-limit
  modules/     auth, employees, attendance, leave, holidays, dashboard, ai, health
  utils/       date (working-day engine), http (envelope+asyncHandler), validators, text, mongoose
  routes/      index.ts (sab /api/v1 pe mount)
  app.ts, server.ts
frontend/src/
  lib/         api (axios client), queryClient, cn
  components/  ui/ (Button, Field, Card, Table, Modal, Toast, Badge, Feedback), layout/ (AppLayout, guards)
  features/    auth, dashboard, employees, attendance, leave, holidays, ai, profile
  types/, hooks/, App.tsx, main.tsx
```

## Important config files

- `backend/src/config/env.ts` — **saari env Zod se validate** hoti hai boot pe. Galat config →
  readable error + `process.exit(1)`. `env.aiEnabled` derived flag.
- `backend/src/config/database.ts` — connect + `detectTransactionSupport()` (`hello.setName`).
- `backend/vitest.config.ts`, `frontend/vite.config.ts` (API proxy), Tailwind/PostCSS configs.

## Backend ka ek module kaise bana hai (pattern)

Har feature: `*.model.ts` (Mongoose schema) · `*.routes.ts` (router + middleware) ·
`*.controller.ts` (thin, req unwrap + `sendSuccess`) · `*.service.ts` (business logic) ·
`*.validation.ts` (Zod schemas). Example `employees/`. Controller mein koi business rule nahi.

### Middleware execution order
`authenticate` → `authorize(roles)` → `validate({params,query,body})` → `asyncHandler(controller)`.
`validate` unknown keys strip karta hai (mass-assignment/NoSQL-injection ka pehla bachaav).

### Error handling
Service `ApiError.badRequest/forbidden/conflict(...)` throw karti hai. `asyncHandler` reject ko
`next(err)` tak le jaata hai. `error-handler.ts` ApiError/ZodError/Mongoose errors/`11000` ko
standard envelope mein convert karta hai. Stack trace sirf dev + 500 pe.

### Logging
`lib/logger.ts` Pino, secrets redacted (`passwordHash`, `token`, `AI_API_KEY`, cookie). Dev mein
pretty, warna JSON. Health endpoint logs se ignore.

## Key functions (interview ke liye)

| Function | File | Kya karta hai | Kyun |
|---|---|---|---|
| `countWorkingDays` | utils/date.ts | inclusive range − weekends − holidays | leave duration authoritative backend pe |
| `casualEntitlement` / `sickEntitlement` | leave.engine.ts | pure accrual/pro-rata math | testable, no DB/clock |
| `computeBalances` | leave.service.ts | aggregation se entitlement/used/pending | mutable counter avoid, hamesha correct |
| `withTransaction` | lib/transaction.ts | session + bounded retry | concurrency safety |
| `assertNoCircularReporting` | employee.service.ts | manager chain walk | reporting cycle rokta |
| `evidenceIsGrounded` | ai/documents.ts | quote source mein hai ya nahi | AI hallucination verify |
| `authenticate` | middleware | cookie JWT → DB fresh user | deactivated turant block |

## Concurrency (sabse technical part)

Leave writes `withTransaction` mein. Har op `$inc employee.leaveVersion` same document pe karta
hai → ek employee ke concurrent ops **write-conflict** pe serialize. Status change **conditional
update** (`{_id, status:from}`) se — double transition rukta hai. Detail: `docs/DATABASE_DESIGN.md`.

## Frontend data flow

- **axios client** (`lib/api.ts`) — `withCredentials`, envelope unwrap (`apiGet/apiSend`), 401 pe
  `AUTH_EXPIRED_EVENT` emit (AuthContext clear kar deta hai).
- **TanStack Query** — har feature ka `*.api.ts` hooks deta hai; mutation ke baad **targeted
  invalidation** (e.g. leave → `['leave']`+`['dashboard']`).
- **Forms** RHF + Zod resolver; errors inline. **Toasts** success/error ke liye.
- **Routing** `App.tsx`; `ProtectedRoute` (auth) + `RoleRoute` (role) sirf UX guards.

## Naya module kaise add karein

1. `modules/<name>/` mein model → validation → service → controller → routes banao.
2. `routes/index.ts` mein `apiRouter.use('/<name>', <name>Router)`.
3. Frontend `features/<name>/<name>.api.ts` hooks + page; `App.tsx` route + `nav.ts` item.
4. Zod schemas se validate; service mein ownership; test likho.

## API debug kaise karein

- Health: `curl localhost:5000/api/v1/health`.
- Login + cookie jar:
  `curl -c jar -X POST localhost:5000/api/v1/auth/login -H 'Content-Type: application/json' -d '{"email":"hr@northwind.test","password":"Password123!"}'`
  phir `curl -b jar localhost:5000/api/v1/dashboard`.
- Pino logs terminal mein dikhte hain; errors structured.

## MongoDB inspect (Compass / mongosh)

- Connect (your real DB): `mongodb://127.0.0.1:27017/hrmsportal`.
- mongosh: `mongosh "mongodb://127.0.0.1:27017/hrmsportal"` →
  `db.employees.countDocuments()`, `db.leaverequests.find({status:'PENDING'})`,
  `db.employees.getIndexes()`.
- Compass mein wahi URI; `hrmsportal` database kholo — collections: `employees`,
  `attendances`, `leaverequests`, `holidays`.
- (Tests ka data alag `hrmsportal_test` DB mein 27018 par hota hai — real data ko touch nahi karta.)

## Tests chalana

`npm test` (root) — `pretest` hook khud bundled replica set (27018) start kar deta hai, phir
sab chalte hain. Unit (pure) hamesha chalte; integration bundled RS par. Isolation: alag
`hrmsportal_test` DB (27018), `beforeEach` clear — real data safe. Detail: `docs/TESTING.md`.

## Gotchas / cheezein jo maine fix kin

- **Holiday duplicate index** (field `unique` + explicit `index`) → `syncIndexes` crash. Explicit
  hata diya.
- **toJSON typing** → shared `utils/mongoose.ts#toJSONOptions()`.
- **Date off-by-one** avoid karne ke liye sab UTC-midnight; "today" sirf company TZ se.
- **bcryptjs** (pure JS) use kiya, native `bcrypt` nahi — Windows pe build issues avoid.
