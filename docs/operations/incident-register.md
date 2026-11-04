# ALAXEE Start — Incident Register

> Status: v1.0 — open ledger of recorded faults. Append-only; never rewrite a past entry's recorded facts.
> Division of labor: `incident-response.md` (IRS-1) governs how to triage and investigate. This ledger records the **outcome** of each incident. New incidents follow IRS-1, then append a block here.
> Recording rules (see IRS-1): never write correlation as root cause; a single passing run is not proof of a long-term fix; past entries must not be rewritten to claim a fix that did not happen. Unproven root cause is `UNVERIFIED`. Severity levels are project-internal recommendations.
> SHA / run IDs: record the exact identifier. If a value is unknown, mark `UNKNOWN` rather than inventing one.

## How to append

Add a new entry block below. Keep the field order identical. Date in UTC. If any field is unmeasured, use `UNVERIFIED` / `UNKNOWN`.

---

## INC-001 — 64K output token limit

- **Date (UTC)**: 2026-11-04
- **Level**: SEV-3
- **Symptom**: Assistant turn aborts/truncates at ~64K output tokens ("output exceeded 64K tokens").
- **Impact**: Long responses, multi-step pipelines, large audits may fail.
- **Evidence / source**: USER-REPORTED + INFERENCE from observed truncation on large turns.
- **Root cause**: OFFICIAL — Claude Code caps a single assistant turn at ~64K output tokens.
- **Fix**: Narrow output, or decompose the task into smaller turns.
- **Re-test**: A single narrow re-run passing is NOT proof of reliability; repeat under load.
- **Anti-recurrence**: Rule in local-ai-reliability.md §1 and §7.
- **Status**: OPEN — long turns still require manual output budgeting.
- **Next action**: MEASURE repeated large-task failure rate on this Ollama build.

## INC-002 — Auto / manual Compact failed to generate a faithful summary

- **Date (UTC)**: 2026-11-04
- **Level**: SEV-2
- **Symptom**: Compact unable to generate a summary; session memory degraded.
- **Impact**: Recovery across sessions unreliable.
- **Evidence / source**: RUN — Compact observed unable to produce a summary.
- **Root cause**: UNVERIFIED — root cause of Compact summary failure not yet proven.
- **Fix**: Recovery path that does NOT depend on Compact: git checkpoint + written `PROJECT_STATE.md` ledger.
- **Re-test**: Ledger recovery confirmed by re-reading AGENTS + PROJECT_STATE across sessions.
- **Anti-recurrence**: Rule in local-ai-reliability.md §2 and §9.
- **Status**: MITIGATED — recovery works via state ledger; root cause still UNVERIFIED.
- **Next action**: Investigate why Compact cannot generate the summary; mark UNVERIFIED until proven.

## INC-003 — Auto classifier timeout blocked git commit

- **Date (UTC)**: 2026-11-04
- **Level**: SEV-3
- **Symptom**: Local command classifier (Ollama model `claude-Ornith-1.5-35B-A3B.Q4_K_M`) reported "temporarily unavailable (timed out)" and refused `git commit`.
- **Impact**: Publication of AGENTS.md (+106) and PROJECT_STATE.md (+34) blocked; left staged/uncommitted.
- **Evidence / source**: RUN — classifier refusal captured; git status confirmed changes staged, not pushed.
- **Root cause**: UNVERIFIED — classifier availability, not git correctness; no evidence of a real git fault.
- **Fix**: Stop, do NOT bypass or broaden permissions; wait and retry.
- **Re-test**: Retry after classifier recovers; do not treat as fixed by a single success.
- **Anti-recurrence**: Rule in local-ai-reliability.md §5 and IRS-1 §8.
- **Status**: OPEN — no commit, no push performed.
- **Next action**: Re-attempt commit only after classifier recovers; confirm upstream alignment.

## INC-004 — Ollama performance anomaly

- **Date (UTC)**: 2026-11-04
- **Level**: SEV-3
- **Symptom**: Ollama 35B speed benchmarked twice; readings inconsistent across runs.
- **Impact**: Local inference latency unpredictable; task sizing uncertain.
- **Evidence / source**: RUN — two separate measurements recorded.
- **Root cause**: UNVERIFIED — variance source (cold start, CPU/GPU, prompt eval vs generation) not separated.
- **Fix**: Record cold start / hot start / prompt eval / generation / total latency / CPU/GPU separately.
- **Re-test**: Require a small sample, not a single run, to establish a baseline.
- **Anti-recurrence**: Rule in local-ai-reliability.md §6 and §12.
- **Status**: OPEN — metrics recorded, root cause of variance UNVERIFIED.
- **Next action**: Benchmark under fixed load and separate prompt-eval from generation cost.

## INC-005 — Home page performance

- **Date (UTC)**: 2026-11-04
- **Level**: SEV-3
- **Symptom**: Home init waits on geocoding, forecast data, and signed-wallpaper URL before its initialization promise completes.
- **Impact**: Perceived slow load; serial dependency on external requests.
- **Evidence / source**: SOURCE — architecture/README baseline + performance-baseline.md.
- **Root cause**: INFERENCE — serial await of geocoding/forecast/signed-URL.
- **Fix**: Parallelize independent reads; bound the wallpaper signed-URL wait.
- **Re-test**: Measure load time before/after under same conditions; repeat, not once.
- **Anti-recurrence**: Add to performance-baseline.md after a measured change.
- **Status**: NOT FIXED — diagnosis recorded; remediation not implemented.
- **Next action**: Implement one variable change, then measure.

## INC-006 — CI / Preview SHA drift risk

- **Date (UTC)**: 2026-11-04
- **Level**: SEV-3
- **Symptom**: CI / Virtual QA results may be read against the wrong commit; stale Preview serving an older commit.
- **Impact**: Validation results not tied to the actual change.
- **Evidence / source**: RUN — CI #326 and Virtual QA #224 belong to old SHA `1ef36d0`, which does not contain the new AGENTS rule.
- **Root cause**: INFERENCE — results carried across a different SHA.
- **Fix**: Tie PR head SHA == workflow merge SHA == Preview marker SHA; any mismatch downgrades to `UNVERIFIED`.
- **Re-test**: Re-run CI/VQA against the new SHA; confirm marker match.
- **Anti-recurrence**: Rule in ci-qa-preview-runbook.md §Identity rules and §5.
- **Status**: OPEN — no new SHA has been committed or deployed.
- **Next action**: After commit, verify the new remote SHA and its CI/VQA/Preview for that exact SHA.

## INC-007 — Windows terminal flicker

- **Date (UTC)**: 2026-11-04
- **Level**: SEV-3
- **Symptom**: Transient visual flicker on the Windows terminal during tool execution.
- **Impact**: Cosmetic; may obscure output.
- **Evidence / source**: USER-REPORTED.
- **Root cause**: UNVERIFIED — not yet isolated to terminal, shell, or tool output.
- **Fix**: NONE — awaiting diagnosis.
- **Re-test**: NONE — not yet reproducible on demand.
- **Anti-recurrence**: Investigate only if it recurs and blocks reading output.
- **Status**: OPEN — reported, not diagnosed.
- **Next action**: Reproduce under a stable terminal and capture a screenshot.

---
<!-- END OF REGISTER — append new entries in the same format below this line. -->


## Status follow-up — 2026-11-05 (Asia/Singapore)

This follow-up preserves the original incident entries above. It updates only the current interpretation using later evidence.

### INC-005 — Home page performance

- **New evidence**: docs/architecture/performance-baseline.md records source-level mitigations in the development branch: shared settings reads, non-blocking weather refresh, and progressive application of visual preferences before the private wallpaper URL resolves.
- **Owner-reported retest**: the 2026-11-04 motion-off A/B test produced no major perceived smoothness improvement (recorded in PROJECT_STATE.md §43).
- **Current assessment**: **PARTIALLY ADDRESSED; user-visible performance symptom remains OPEN; root cause UNVERIFIED**. No reproducible DevTools Network/Performance baseline (TTFB, request waterfall, LCP/CLS, long tasks, image decode/paint) has been recorded yet. The source-level mitigations must not be presented as proof that the perceived lag is fixed.
- **Next action**: continue from the existing diagnostic sequence: isolate the remaining visual/compositing path with the pending reversible backdrop-filter A/B; if no material change, move to JavaScript/event/frame-timing evidence. Do not make speculative CSS or caching changes.

### INC-006 — CI / Preview SHA identity

- **New evidence**: PR #1 head 2df2f32748e731e63d1058dc851cd767fe751bf4 was checked live on 2026-11-05. CI #327 (run ID 41832945067) and Virtual QA #225 (run ID 41832945009) both completed successfully for that exact SHA. The Cloudflare Pages check completed successfully and reported immutable Preview https://d9c4d44a.alaxee-start.pages.dev. Virtual QA's Preview-resolution and exact-build-match steps completed successfully; artifact virtual-qa-225 (ID 13324321110) was uploaded.
- **Current assessment**: **MITIGATED for this checkpoint SHA**. This confirms the identity chain for one exact head; it does not remove the requirement to re-check each future SHA. The earlier INC-006 event remains historically accurate and is not rewritten.
- **Next action**: after any new commit, verify the new PR head, CI, Virtual QA and Preview marker against that new full SHA. Do not reuse run #327 / #225 for a different SHA.

