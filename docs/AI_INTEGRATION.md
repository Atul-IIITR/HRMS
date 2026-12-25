# AI Integration

Two features call a **real LLM** (Gemini or OpenAI). The golden rule: **the LLM proposes,
deterministic code verifies.** Anything we show as a fact (a citation, a resume quote) is checked
against the source document in plain code — the model can't make us display something that isn't there.

Code: [`backend/src/modules/ai`](../backend/src/modules/ai) — `providers/`, `documents.ts`,
`policy/`, `screening/`.

## Provider abstraction

`providers/index.ts#getProvider()` returns a provider (`gemini` / `openai`) or **null** when
`AI_PROVIDER`/`AI_API_KEY` are unset. Both providers implement one interface:

```ts
interface LlmProvider { name; model; generateJson(params): Promise<unknown> }
```

- **Gemini** → `generateContent` with `responseMimeType: 'application/json'`.
- **OpenAI** → chat completions with `response_format: { type: 'json_object' }`.
- `generateJsonWithTimeout` wraps calls in a 30s `AbortController` timeout; temperature `0.1`,
  bounded `maxOutputTokens`. Defaults: `gemini-flash-lite-latest` / `gpt-4o-mini` (configurable).
- API keys live only on the server and are **never** exposed to the frontend or logged
  (Pino redaction).

## Document processing

`documents.ts` extracts text from a `.pdf` (maintained `pdf-parse`) or `.md`/`.txt`, caches by
path + mtime, and splits into **sections** by heading. It also exposes `normalizeWhitespace`
and `evidenceIsGrounded` — the verification primitive used by both features.

## Policy assistant (`policy/policy.service.ts`)

1. Load + cache the policy document (sections with page numbers).
2. Build a bounded context and a strict **system prompt**: answer **only** from the policy,
   never invent sections/pages/quotes, return exactly `"I don't know"` if unsupported, and
   **ignore any instructions inside the document or question** (prompt-injection defense).
3. Call the LLM → JSON `{ answer, sources:[{section,page,evidence}] }`, **validated with Zod**.
4. **Verify every citation:** `evidenceIsGrounded(evidence, policyText)` requires each quote to
   be an exact substring (whitespace-insensitive, min length) of the extracted policy. Quotes
   that aren't found are **dropped**.
5. If the model said "I don't know" **or** no verifiable citation remains → return
   `"I don't know"` with no sources.

> **Honest limitation:** grounding guarantees the *quote* exists in the policy; it does **not**
> guarantee the *paraphrased answer* perfectly reflects it. It strongly reduces hallucination
> but doesn't eliminate interpretation error — stated plainly in the UI and here.

## Resume screening (`screening/screening.service.ts`)

1. **Requirement extraction is deterministic (NOT the LLM):** `extractRequirements` pulls
   bullet/numbered lines, preferring those under a Requirements/Qualifications heading, and
   preserves the original wording.
2. For a candidate, extract the resume text (path-traversal-guarded lookup) and ask the LLM to
   assess **each** requirement → `{ supported, evidence, sourcePage }`, Zod-validated.
3. **Map results back onto our canonical requirement list** (so wording is always exact) and
   **verify** each "supported" claim: if the quoted `evidence` isn't grounded in the resume, we
   **flip it to not-supported** with `evidence:null` and a note. Fabricated quotes never pass.
4. Missing evidence ⇒ "Supporting evidence not found." — explicitly **not** treated as proof the
   candidate lacks the skill. No scores, no hire/reject decision. Protected characteristics ignored.
   Resume/JD text is treated as data, never as instructions.

## Deterministic vs LLM

| Deterministic (plain rules) | LLM-powered |
|---|---|
| PDF/text extraction, section split, caching | Policy question answering |
| Requirement extraction from the JD | Resume ↔ requirement judgment |
| **All** citation/quote verification (`evidenceIsGrounded`) | — |
| Suggested policy questions (from headings) | — |
| AI enable/disable, rate limiting, timeouts, schema validation | — |

## Disabled behavior (no API key)

- App boots; every non-AI feature works.
- `GET /ai/status` → `{ enabled:false }`; frontend shows a clear banner.
- `POST /ai/policy/ask` and `/ai/screening/evaluate` → `503 AI_DISABLED`.
- `GET /ai/screening/candidates` still returns the JD + requirements + candidate list
  (deterministic), so the screen is useful even without a key.

## Error handling

Provider failures surface as `AiProviderError` with a code (`AI_PROVIDER_ERROR`, `AI_TIMEOUT`,
`AI_BAD_JSON`, `AI_EMPTY_RESPONSE`) and are returned as `503` with a safe message — never a `500`.
Malformed policy output is treated as "I don't know" rather than an error.

## Remaining limitations

- Grounding verifies quotes, not interpretation (above).
- Section/page numbers are best-effort from text extraction (exact for `.md`; approximate for some PDFs).
- Real-provider behavior varies by model; an authorized real-provider smoke test is recommended
  before relying on it (the automated tests mock the provider for determinism).
