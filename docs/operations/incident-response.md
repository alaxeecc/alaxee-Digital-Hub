# ALAXEE Start — Incident Response Standard (IRS-1)

> Status: v1.0 — project-internal convention for triaging, investigating, and recovering from a fault.
> Scope: applies to production-impacting and reliability-relevant faults (CI failures, Virtual QA regressions, deploy/Preview faults, data/RLS/auth issues, model/classifier incidents). Not every question or task is an incident; only events that change a shipped state or reveal a reliability risk.
> Division of labor: this document governs **response and investigation discipline**. `local-ai-reliability.md` governs the **local model/classifier environment** (64K, Compact, classifier timeout, Ollama metrics). `ci-qa-preview-runbook.md` governs the **CI/VQA/Preview execution** of a change. When a fault involves a classifier/model, read LARS-1; when it involves CI/QA, read the runbook; use IRS for how to respond and record.

## 1. Severity and impact scope

Severity levels are **project-internal recommendations**, not an industry standard. Assign the lowest that fits; re-evaluate if scope widens.

| Level | Definition | Examples |
|---|---|---|
| SEV-1 | Production down, user data at risk, auth/RLS breach | deploy fault, data loss, leaked personal records |
| SEV-2 | Major feature broken, large user impact, no data loss | Virtual QA regression on core flow, broken navigation |
| SEV-3 | Minor bug, work-around exists, isolated | cosmetic, single-profile issue |
| INFO | Investigation open, no active impact | transient warning, anomaly to confirm |

- **Impact scope**: name affected users, data paths, pages, and whether it is reproducible on demand.

## 2. Fact classification (never write correlation as root cause)

Classify every statement in the record:

- `USER-REPORTED` — reported by an owner/user, not yet confirmed by evidence.
- `SOURCE` — proven from code, types, config, or repo state.
- `RUN` — proven from a live or logged run (exact SHA + run ID).
- `INFERENCE` — deduced; explicit; a deduction is not a cause.
- `UNVERIFIED` — not yet checked.

Correlation between two events is **not** a root cause. Mark `INFERENCE` until an experiment disproves the alternative.

## 3. Protect the scene and preserve the original error

- Capture the **raw** error text, stack trace, response headers, and exact commands before anything changes.
- Record the exact SHA, run ID, and Preview URL at first observation.
- Do not run fixes, commits, or deploys over the scene. Preserve `journal.jsonl` / session export before diagnosis.

## 4. Hypothesis and refutation experiment

- State **one** root-cause hypothesis with its falsification test: "if H is true, then X must happen; if X does not happen, H is wrong."
- Prefer the simplest hypothesis consistent with evidence.
- Record the failed refutation; a disproven hypothesis is progress.

## 5. One critical variable at a time

- Change **one** variable per attempt. Changing two at once makes the result uninterpretable.
- Record every change with its command and the observed delta.

## 6. Fix and re-test under the same conditions

- Reproduce the fault, apply the fix, then re-run the **same** test under the **same** conditions (same SHA, same inputs).
- A single passing run is **not** proof of long-term reliability. Repeat until stable; record count.

## 7. Regression check and risk assessment

- Run the full relevant suite (CI + Virtual QA) after a fix.
- Assess: does the fix break existing behavior, user data, or a compatibility boundary (e.g., existing layout/profile format)?
- Note rollback path before deploying.

## 8. Escalation and blocker record

- If the root cause cannot be resolved, escalate: name the owner, the boundary crossed (production, data, auth/RLS, DNS), and why it needs authorization.
- Record as a **blocker** with: observed symptom, what was tried, what is `UNVERIFIED`, and the decision needed.
- Do not proceed past a safety boundary without explicit owner authorization.

## 9. Recovery and single next action

- State the recovery: what is safe to resume, and what is confirmed restored.
- End the record with **one** concrete next action. If pending, the next action is to re-check that exact run; do not poll.

## 10. Registering the incident

Append one block to the incident register (create `docs/operations/incident-register.md` if it does not exist):

- **ID** / **date (UTC)** / **level** / **SHA + run ID**
- **Symptom** (classified facts) / **Root cause** or `UNVERIFIED`
- **Response** (per §3–§6) / **Resolution** or **Blocker/escalation**
- **Recovery** / **Next action** / **Lessons** (one line for which standard applies)

Do not commit the register to `main`; keep it on the active non-production branch or in a separate review path. Never put secrets, credentials, or personal data into a record.
