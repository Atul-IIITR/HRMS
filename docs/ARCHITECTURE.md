# Architecture

## Why these choices

- **Modular monolith (feature-based):** for a 40-person HRMS, one deployable unit with clear
  module boundaries is simpler to run, test and reason about than microservices — no network
  hops, one transaction scope for leave, trivial local setup. Each feature owns its
  `model / routes / controller / service / validation`, so boundaries stay clean and a feature
  can later be extracted if ever needed.
- **MERN + TypeScript:** one language across the stack, strong typing end-to-end (Zod on the
  wire, Mongoose schemas in the DB, TS types in React), and a huge ecosystem. TypeScript strict
  mode catches whole classes of bugs before runtime.
- **MongoDB + Mongoose:** flexible document model fits HR records; a single-node replica set
  gives us ACID multi-document transactions for the leave engine. Mongoose provides schema
  validation, indexes, middleware and typed models — so we don't add a redundant repository layer.

## Request lifecycle (Express)

```
HTTP request
  → helmet (security headers)
  → cors (credentials, CLIENT_URL)
  → json/urlencoded body parser (1mb limit)
  → cookie-parser
  → pino-http (structured request logs)
  → /api/v1 router
      → [rate-limit]        (login, AI endpoints)
      → authenticate        (verify cookie JWT, load user from DB, check isActive)
      → authorize(...roles) (coarse role gate)
      → validate(zod)       (params/query/body → typed, unknown keys stripped)
      → controller          (thin: unwrap req, call service, send envelope)
          → service         (business logic, ownership checks, transactions)
              → Mongoose model → MongoDB
  → notFoundHandler (unmatched routes → 404)
  → errorHandler    (ApiError/Zod/Mongo → standard { success:false, error })
```

Key properties:
- **Thin controllers, focused services.** Controllers never contain business rules.
- **Centralized errors.** Services throw `ApiError`; the one error handler formats every
  response and never leaks stack traces or raw Mongo errors.
- **Centralized config.** `config/env.ts` validates all env vars with Zod at boot — bad config
  fails fast with a readable message.
- **Server-enforced security.** `authenticate` re-reads the user from the DB every request;
  fine-grained ownership lives in services (depends on data relationships).

## System diagram

```mermaid
flowchart TB
  subgraph Client["Frontend — React + TS (Vite)"]
    UI[Pages & components]
    RQ[TanStack Query cache]
    AX[axios client /api/v1]
    UI --> RQ --> AX
  end

  subgraph Server["Backend — Express + TS (modular monolith)"]
    MW[Middleware: helmet, cors, auth, authorize, validate]
    subgraph Modules
      AUTH[auth]
      EMP[employees]
      ATT[attendance]
      LEAVE[leave engine]
      DASH[dashboard]
      HOL[holidays]
      AI[ai: policy + screening]
    end
    ERR[Centralized error handler]
    MW --> Modules --> ERR
  end

  DB[("MongoDB rs0\nindexes · transactions")]
  LLM[["LLM provider\nGemini / OpenAI (optional)"]]

  AX -- "REST, HTTP-only cookie" --> MW
  Modules -- Mongoose --> DB
  AI -. "fetch (timeout, Zod-validated)" .-> LLM
```

## Frontend architecture

- **Feature folders** mirror the backend (`features/auth|employees|attendance|leave|...`),
  each with its API hooks (`*.api.ts`) and pages/components.
- **Server state** via **TanStack Query** — caching, loading/error states, and **targeted
  invalidation** after mutations (e.g. applying leave invalidates `['leave']` and `['dashboard']`).
- **Forms** via React Hook Form + Zod resolvers; a **centralized axios client** attaches the
  cookie, unwraps the `{success,data}` envelope, and emits an event on 401 so the app logs out.
- **Auth** is a small context backed by a `['me']` query; route guards (`ProtectedRoute`,
  `RoleRoute`) are **UX only** — the server is the source of truth.

## Configuration & error handling

- `config/env.ts` — single validated config object (`env`), with `aiEnabled` derived flag.
- `config/database.ts` — connection + transaction-support detection; exposes an actionable
  message when the replica set is missing.
- `lib/api-error.ts` + `middleware/error-handler.ts` — one error type, one formatter.
- `lib/logger.ts` — Pino with secret redaction; pretty in dev, JSON otherwise.

## Future scalability

If load ever demanded it: read replicas + the existing indexes cover most read paths; the
leave module's transaction boundary and `leaveVersion` conflict key are already the hard part
of extracting it into its own service; the AI providers are already behind an interface and
could move to a queue/worker for batch screening. None of this is needed at the assessment's scale.
