# One-Page Note — AI-Powered HRMS Portal (Northwind Labs)

**Repo:** https://github.com/Atul-IIITR/HRMS · **Stack:** MERN + TypeScript · **Setup:** `npm install` → `npm run setup` → `npm run dev`
**Demo logins** (password `Password123!`): `hr@northwind.test` · `manager@northwind.test` · `employee@northwind.test`

---

### 1. Decisions I made where the brief was unclear

- **Leave accrual timing.** Casual leave (12/yr) is accrued **1 per month** and future months are *not* pre-credited, so an employee can never spend entitlement they haven't earned yet. Sick leave (8/yr) is credited up front but **pro-rated for mid-year joiners** (`floor(8 × eligibleMonths / 12)`).
- **Dates are timezone-safe.** Date-only business fields are stored as **UTC midnight** and all weekend/holiday math is UTC (deterministic); the company timezone only decides what "today" is.
- **Self-review is blocked for everyone, including HR** — nobody approves their own leave. **Cross-year** requests are rejected (one request per calendar year), and leave is counted in **whole working days** (half-day exists only for attendance).
- **Concurrency.** Leave operations run in **MongoDB transactions** and serialize on the employee document (`leaveVersion`), so two simultaneous requests can't overdraw a balance or slip past the overlap check.
- **Data.** The official assessment data files weren't in the workspace, so the repo ships **clearly-labelled synthetic fixtures** (40 employees, holidays, a policy doc, a JD, 5 resumes). The loader prefers real files if dropped into `data/`.

### 2. Which AI tools I used, and for what

- **Claude (Claude Code)** — development: scaffolding the feature-based modular monolith, the transactional leave engine, server-side RBAC, the AI grounding/verification layer, the test suite, and this documentation; and running the end-to-end verification pass.
- **Google Gemini (`gemini-flash-lite-latest`)** — the *product* LLM at runtime, powering the two AI features (policy Q&A and resume screening). It is called behind a provider abstraction, and all citation/quote verification around it is plain deterministic code, not the model.

### 3. Two things the AI got wrong, and how I caught them

- **Wrong/stale model id.** The first Gemini model id the AI picked (`gemini-2.0-flash`) came back **404 "no longer available"**, and a suggested replacement **503'd under load**. I caught it by **actually hitting the `/ai/policy/ask` endpoint** instead of trusting the code — then queried the provider's available-models list and pinned the stable alias `gemini-flash-lite-latest`, which now passes live.
- **A test that "passed" but proved nothing.** An automated screenshot of the "I don't know" case was captured while the UI still said *"Thinking…"*, because the wait condition matched the phrase "I don't know" that also appears in the page's **static description text**. I caught it by **visually reviewing every screenshot** before shipping, and fixed the wait to key off the actually-rendered answer. (Similarly, an end-to-end leave request returned `400 INSUFFICIENT_LEAVE_BALANCE`; a status assertion in the test surfaced it, and I confirmed it was *correct* accrual behaviour, not a bug.)

### 4. What I'd do with one more week

- **Deploy a live URL** (Render/Railway + MongoDB Atlas) so there's zero local setup for reviewers.
- **Notifications** — email / in-app alerts on leave status changes, and a manager approvals digest.
- **CI + browser E2E** — wire the existing 54 unit/integration tests into GitHub Actions and add Playwright end-to-end tests.
- **An AI evaluation set** — a golden set of policy Q&A and screening cases run on each change, to catch grounding/accuracy regressions automatically.
- **Polish** — richer attendance calendar, an audit log for privileged actions, and an accessibility pass (keyboard nav, ARIA, contrast).
