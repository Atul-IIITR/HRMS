# Database Design

MongoDB + Mongoose. Four collections. Date-only business fields are stored as **UTC midnight**
(see `docs/BUSINESS_RULES.md`). All models use Mongoose `timestamps` and a shared `toJSONOptions()`
transform that exposes `id`, drops `_id`/`__v`, and strips sensitive fields.

## Collections & relationships

```mermaid
erDiagram
  EMPLOYEE ||--o{ EMPLOYEE : "managerId (self-ref)"
  EMPLOYEE ||--o{ ATTENDANCE : "employeeId"
  EMPLOYEE ||--o{ LEAVEREQUEST : "employeeId"
  EMPLOYEE ||--o{ LEAVEREQUEST : "reviewedBy"
  HOLIDAY  }o..o{ LEAVEREQUEST : "excluded from working days"

  EMPLOYEE {
    ObjectId _id
    string employeeCode UK
    string email UK
    string passwordHash "select:false"
    enum role "HR_ADMIN|MANAGER|EMPLOYEE"
    ObjectId managerId FK "self, nullable"
    date joiningDate
    bool isActive
    date deactivatedAt
    int leaveVersion "concurrency"
  }
  ATTENDANCE {
    ObjectId _id
    ObjectId employeeId FK
    date date
    enum status "PRESENT|ABSENT|HALF_DAY"
    ObjectId markedBy FK
  }
  LEAVEREQUEST {
    ObjectId _id
    ObjectId employeeId FK
    enum leaveType "CASUAL|SICK"
    date startDate
    date endDate
    int leaveYear
    int totalDays
    enum status "PENDING|APPROVED|REJECTED|CANCELLED"
    array statusHistory "embedded audit"
  }
  HOLIDAY {
    ObjectId _id
    string name
    date date UK
  }
```

## `employees`

- **Self-referencing `managerId`** (ObjectId → Employee, nullable) models the reporting tree.
- `passwordHash` has `select: false` — never returned unless explicitly selected (login only).
- **Soft deactivation:** `isActive=false` + `deactivatedAt`; records are never deleted, so
  attendance/leave history is preserved.
- `leaveVersion` is the **write-conflict key** bumped inside leave transactions (see below).
- Guards (in `employee.service.ts`): manager must exist, be active, and be
  HR_ADMIN/MANAGER; no self-manager; **no circular reporting** (`assertNoCircularReporting`
  walks the chain upward).

**Indexes & why:**
| Index | Query it serves |
|---|---|
| `employeeCode` unique | business identity, seed idempotency |
| `email` unique (normalized) | login, duplicate prevention |
| `{ role: 1, isActive: 1 }` | manager-eligibility dropdown, role filters |
| `{ managerId: 1 }` | "my direct reports" / team scoping |
| `{ department: 1 }` | department filter |

## `attendance`

- One record per employee per business date.
- **Unique compound `{ employeeId: 1, date: 1 }`** → enables an **atomic upsert**
  (`findOneAndUpdate(..., { upsert: true })`) so marking twice updates instead of duplicating.
- Unmarked days are **not** stored as absent — the monthly view derives "unmarked" from the
  calendar, so attendance stays truthful.

## `leaverequests`

- **Embedded `statusHistory[]`** (audit trail) — chosen over a separate collection because the
  history is small/bounded and always read with its parent, and embedding keeps the status
  change + audit entry **atomic** in one update. Documented trade-off.
- `leaveYear` is denormalized for fast per-year balance aggregation.

**Indexes & why:**
| Index | Query it serves |
|---|---|
| `{ employeeId: 1, leaveYear: 1, status: 1 }` | balance aggregation (entitlement/used/pending) |
| `{ employeeId: 1, startDate: 1, endDate: 1 }` | overlap detection within an employee |
| `{ status: 1, createdAt: -1 }` | pending-approval queues (then scoped to a manager's reports) |

## `holidays`

- Unique `date` (prevents duplicates; also serves the leave engine's date-range scan). The
  engine loads holidays for a range in **one indexed query** (`getHolidayKeySet`) — no per-date lookups.

## Transactions & concurrency

- Multi-document transactions require a replica set (`rs0` on 27018). `config/database.ts`
  **detects** transaction support at boot; `lib/transaction.ts#withTransaction` runs work in a
  session and **retries** on `TransientTransactionError` / `WriteConflict` (bounded).
- **Why transactions alone aren't enough:** two concurrent applies insert *different* documents,
  so they wouldn't conflict — both could read a stale balance and overdraw. Fix: every leave
  operation does `$inc: { leaveVersion: 1 }` on the **same employee document** inside the
  transaction, forcing concurrent operations for that employee to contend on one document. The
  loser retries and re-reads committed state. Status changes additionally use a **conditional
  update** (`{_id, status: expectedFrom}`) so double-approve/double-cancel can't both apply.
- If the replica set is missing, leave writes fail with `503 TRANSACTIONS_UNAVAILABLE` and
  setup help — never a silent unsafe write.

## Query practices

`.lean()` for read-only queries, field **projections**, **aggregation** for balances and
dashboard summaries, batched lookups to avoid N+1 (e.g. resolving manager names for a list in
one `$in` query), atomic update operators, and graceful duplicate-key (`11000`) handling.
