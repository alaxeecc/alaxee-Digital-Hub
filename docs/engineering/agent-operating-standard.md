# ALAXEE Start — Agent Operating Standard (AOS-1)

> Status: v1.0 — execution contract for all agents.
> Relation: implements the "Design Proposal, Adversarial Review and Evidence Validation" rule written into the repository-root `AGENTS.md`. This file is the **how**; `AGENTS.md` states the **that**. Do not duplicate rules here that already exist verbatim in `AGENTS.md`; link instead.

The intent of this standard is to prevent two failure modes observed in this repository: (a) an agent proving only why its plan is good, and (b) long multi-step turns that disconnect before delivering and force the owner to re-type context. Every rule below has a **trigger** (when it applies) and a **verification** (how it is checked).

## 1. Requirement understanding and scope control

**Trigger:** any task phrased as a change, plan, or decision — never a pure read-only inspection.

Before proposing, record in one short block:
- What the owner wants solved (one sentence).
- End result, in observable terms.
- Constraints that already exist (cite file/function).
- What must not change.
- Success criterion.
- Explicitly out of scope (name it).

**Verification:** if the block is empty, re-read the prior checkpoint in `PROJECT_STATE.md` and the cited source. A task that starts from a single requirement sentence is not understood.

## 2. Plan / implementation separation

**Trigger:** owner asks for a plan, architecture advice, or design review.

**Rule:** submit only the plan. No source, test, config, schema, or `AGENTS.md`/`PROJECT_STATE.md` edit. No commit, no push.

Implementation begins only after an explicit authorizing sentence. If the owner already said "implement," run a brief adversarial review (section 3) then proceed without repeating confirmation.

**Verification:** the diff for a plan turn contains zero application/source lines. If it does, the turn went out of scope.

## 3. Active refutation and adversarial review

**Trigger:** any architecture, interaction, visual, data-model, performance, or product-direction trade-off. Small read-only tasks are exempt.

After drafting the plan, run one independent reverse review drawn from these questions (select the relevant ones, do not echo all):
- Which premises may be wrong?
- What capability already exists that was ignored?
- Will this break existing functionality or user data?
- Are old and new compatible? Rollback / downgrade / failed-upgrade path?
- Partial write, duplicate submit, network drop, concurrency?
- Unknown / old / malformed data? Expired login, missing permission, API timeout, empty / error?
- New performance cost? Mobile, narrow screen, keyboard, accessibility affected?
- Simpler lower-risk path? Unnecessary abstraction or dependency?

**Verification:** at least one concrete counterexample plus a mitigation. If a critical risk stays unresolved, list it as a **blocker** and do not call the plan mature. The agent must not agree with the owner or another model to please them; it judges from project evidence.

## 4. Evidence classification

**Trigger:** every task that makes a factual claim.

Classify each factual statement with one tag; do not tag unverified claims:
- `SOURCE` — proven from source, type, or definition (cite file:line).
- `RUN` — proven from a live or logged run result.
- `INFERENCE` — deduced; mark explicitly; a deduction is not a passing test.
- `UNVERIFIED` — not yet checked; never state as fact.

**Verification:** a claim without a tag is `UNVERIFIED`. Never describe a fixture, mock, or CI result as a live provider fact.

## 5. Quantified acceptance and repeatability

**Trigger:** tasks claiming "verified," "passing," or "complete."

State the check with an exact identifier: the exact SHA, the run/commit ID, and the command. "A successful build is not a successful deployment; a Preview is not Production."

**Verification:** the report names the exact SHA and run and links it. A success carried from a different SHA or without a run ID is invalid. Stale Preview, stale CI, and stale QA are each `UNVERIFIED` for any later change.

## 6. Task splitting and per-turn delivery

**Trigger:** multi-step work (audit → implementation → CI → QA → review is a pipeline, not one turn).

Break into small, independently verifiable units. Complete at most **one** unit per response: one focused inspection, one coherent edit, or one verification pass. Then write a checkpoint.

**Verification:** a response that chains an entire audit through QA in one turn is out of compliance even if it succeeded.

## 7. Output budget and staged delivery for long tasks

**Trigger:** any response expected to exceed one screen of tool calls or to run a long pipeline.

State the one immediate goal first. Report a durable result as soon as supported. Do not hold back evidence for a final dump.

**Verification:** the user receives a useful update before long tool sequences begin and when evidence appears. End each turn stating exactly one next action.

## 8. Checkpoint and automatic interruption recovery

**Trigger:** completing a unit, or a unit failing/blocking/pending.

After each unit, write a compact `PROJECT_STATE.md` checkpoint recording result + one next action. While the integration branch is active, maintain this ledger only on the integration branch (see `AGENTS.md` for the shared-checkpoint rule).

**Recovery on restart:** re-read the root `AGENTS.md` and `PROJECT_STATE.md`, re-verify live branch/PR/head/check/Preview facts, resolve conflicts in order (live evidence > current checkpoint > conversation memory), and continue from the first unfinished action. The owner may start a new chat with a brief "continue" request; the checkpoint must make that possible without the owner re-typing context.

**Verification:** a new session that ends without recovery checks is non-compliant. A pending CI/Preview/QA is a valid checkpoint with its run ID and full SHA — not a failure to be polled.

## 9. Prevent duplicate analysis and duplicate output

**Trigger:** a new turn that touches work a prior turn already did.

Check the current `PROJECT_STATE.md` and `git status` before re-inspecting. If the fact is present or live-verifiable, do not repeat it. Batch related checkpoint changes into one commit; do not commit per-message.

**Verification:** a response that re-dumps repository data already in the checkpoint is non-compliant. Pending is a valid checkpoint; silent waiting is not.

## 10. File, test, and git publication boundaries

**Trigger:** any write, test run, or publication.

- Protect existing files in place; no reset, stash, checkout overwrite, or unstage.
- Before publication: inspect full `git diff` and `git status`; run `git diff --check`; ensure no secrets, env files, generated artifacts, or unrelated changes are staged.
- Commit only the intended paths as one named commit; then push to the authorized branch only.
- Stop and report — do not bypass, broaden permissions, or force — if a test fails, the diff contains secrets/unrelated changes, Git reports divergence, push is rejected, the classifier blocks the command, or the branch/upstream is unexpected.
- Never merge a PR, change `main`, deploy Production, change DNS, alter production data/RLS, or touch `alaxee.cc` without explicit owner authorization.

**Verification:** a publication that succeeds locally but has not been reported with exact branch, full SHA, changed paths, and commands is incomplete. A local success is not remote review.

## Responsibility boundary with local-ai-reliability.md

This AOS governs **agent behavior and delivery discipline**. The upcoming `local-ai-reliability.md` governs the **local model/command-classifier environment** (e.g., command-classifier timeouts that block git commits, model availability, local inference correctness). When a stop condition is triggered by classifier or model unavailability, AOS §10 says stop and report; `local-ai-reliability.md` explains what to do about the underlying environment. Do not bypass a classifier stop to force a commit; treat it as a blocker until the environment recovers.
