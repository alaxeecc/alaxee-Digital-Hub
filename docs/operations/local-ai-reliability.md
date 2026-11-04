# ALAXEE Start — Local AI Reliability Standard (LARS-1)

> Status: v1.0 — governs the **local model and command-classifier environment**: which errors are transient, how to recover, and what must stay `UNVERIFIED`.
> Relation: sibling of `docs/engineering/agent-operating-standard.md`. That standard governs agent behavior and delivery discipline; this one governs the local inference/classifier environment. When a classifier or model unavailability triggers an AOS stop, AOS §10 says stop and report; this document explains what to do about the environment. **Do not bypass a classifier stop to force an action.**

## Evidence levels (label every claim)

- `OFFICIAL` — documented limit or behavior (platform docs / provider docs).
- `MEASURED` — measured on this machine and recorded with the metric.
- `SUGGESTED` — this project's internal recommendation, not a hard limit.
- `UNVERIFIED` — root cause not yet proven. Never carry `UNVERIFIED` forward as a fix.

Never invent performance thresholds. If a metric is not recorded, it is `UNVERIFIED`.

## 1. Claude Code 64K output error — classify and recover

**Symptom**: generation aborted at ~64K output tokens ("output exceeded 64K tokens" or truncated turn).
- `OFFICIAL`: Claude Code caps a single assistant turn at ~64K output tokens.
- **Recovery, in order**: (a) re-run the turn with an explicit `output_limit` in the prompt; (b) decompose into smaller turns; (c) if it persists on a small request, mark a possible environment cap `UNVERIFIED` and do not treat every large task as doomed.
- **History**: a real 64K output abort was observed and recovered by narrowing output.

## 2. Compact (manual / auto)

- **Manual Compact**: request it when context pressure degrades quality.
- **Auto Compact failure**: if the session does not compact, note it and keep explicit checkpoints (`PROJECT_STATE.md`).
- **Critical**: a Compact **cannot be relied on to regenerate a faithful summary**. Prefer an explicit git checkpoint and a written `PROJECT_STATE.md` checkpoint as the durable recovery path — recovery must not depend on the model producing the summary.
- **History**: Compact was observed unable to generate a summary; recovery relied on the state ledger, not on Compact.

## 3. Streaming failure and non-streaming fallback — evidence required

- On a streaming failure, **capture evidence first**: the exact error, the turn index, whether the partial output was received, and the timestamp. Do not silently retry.
- Fall back to non-streaming only after evidence is recorded; do not treat a single failure as proof the model is broken.
- **History**: multiple `Continue` retries still failed on the same turn — recorded as a pattern, root cause `UNVERIFIED`.

## 4. `CLAUDE_CODE_MAX_OUTPUT_TOKENS` — boundary

- `SUGGESTED`: this env var bounds output tokens per turn; it is a **cap, not a fix**. Raising it does not change an inference or environment fault.
- `OFFICIAL`: it does not raise the 64K per-turn ceiling on its own. Set it only to control verbosity, never to "fix" a failing generation.

## 5. Auto classifier timeout and command safety boundary

- `OFFICIAL`: the local command classifier may report an error and decline a command.
- **Never bypass or broaden permissions to force the command**. Treat the stop as a blocker; wait and retry.
- **History**: an `Ollama` classifier reported "temporarily unavailable (timed out)" and refused `git commit`. The commit was not forced; the turn stopped and reported. Bash was **not executed** after the classifier rejected it.

## 6. Ollama metrics — record before claiming speed

Record, when available: **cold start**, **hot start**, **prompt eval** (tok/s), **generation** (tok/s), **total per-turn latency**, and **CPU/GPU utilization**.
- Each value is `MEASURED` only if recorded in this session; otherwise `UNVERIFIED`.
- Do not publish a single run as representative; note sample size.
- **History**: an Ollama 35B model was benchmarked twice; both readings must be recorded, not inferred.

## 7. Context length and output budget

- Track remaining context by reading `git status` / session markers, not by estimating.
- Budget output to the 64K per-turn ceiling; a large turn is split (see §10), not enlarged to hit the ceiling.

## 8. High / XHigh / Ultra / Agent — applicability and compatibility

- Use High/XHigh only when the task's reasoning cost justifies it; note the toggle.
- **Compatibility**: do **not** assume `ultracode`/Ultra mode or parallel Agents are compatible with this local Ollama environment without checking. Mark the compatibility status `UNVERIFIED` until confirmed; do not enable Ultra features that the local model cannot serve reliably.
- `Agent` fan-out: only when the task benefits; each fan-out counts as real work, not free coverage.

## 9. Local session export — JSONL recovery and git checkpoint

- **git checkpoint first**: for long work, commit the durable state to the branch **before** relying on session memory.
- Export / inspect the session (JSONL) when recovery is needed; read `journal.jsonl` before diagnosing an empty workflow result.
- Recovery path that **does not depend on the model**: git checkpoint + written `PROJECT_STATE.md` ledger.

## 10. Long-task staged output and failure recovery

- State one goal, complete one verifiable unit, checkpoint after each unit (success/fail/block/pending).
- Pending is a valid checkpoint with its run ID and full SHA. End the turn after saving it; do not block on a long poll.
- Resume by re-reading AGENTS + PROJECT_STATE, re-verifying live facts, continuing from the first unfinished action.

## 11. Automation fault-test matrix

Before trusting a setup, run a small fault matrix and record which passed:
- 64K output limit (narrow re-run passes?).
- Auto Compact disabled (state-ledger recovery works?).
- Streaming failure with evidence captured (non-stream fallback works?).
- Classifier refuses a command (no bypass, clean stop?).
- Session export + JSONL recovery (ledger intact?).
Each row: `PASSED` / `FAILED` / `UNVERIFIED` with the command and result.

## 12. Project-measured baseline and evidence grade

- Record Ollama metrics (§6) at the grade they support: `MEASURED` (recorded) or `UNVERIFIED` (inferred).
- Never describe a fixture, mock, or single run as a stable benchmark.
- Open items: confirm the 64K cap cause for large tasks; confirm classifier-timeout root cause; confirm Ultra compatibility for this Ollama build.
