# ALAXEE Start — Agent Operating Standard (AOS-1)

> Status: v1.1 — execution contract for all agents.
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

## 11. Blueprint change impact and implementation alignment

**Trigger:** any product, brand, visual, interaction, experience or architecture blueprint is created or changed; or an implementation task touches an area governed by such a blueprint. This includes a blueprint changing while an agent is already working.

**Goal:** after a blueprint revision, bring every affected implementation surface in the authorized project scope into alignment. Do not blindly restart the project, rewrite compliant areas, or treat a small revision as permission for a broad redesign.

### Required procedure

1. **Resolve the authoritative blueprint first.**
   - Read the applicable `AGENTS.md` and `PROJECT_STATE.md`; identify the blueprint path, version, owning repository, authoritative branch / PR and exact commit.
   - Do not assume `main` contains the newest approved direction. A documented Draft PR or designated design branch can be the current source of truth while it remains under review.
   - Check `git status --short` before syncing anything. If the working tree is dirty, preserve it. Fetching a remote ref for reading is permitted; do not use `pull`, branch switching, reset, rebase, stash or merge just to read a blueprint.
   - When the current checkout is stale, fetch the exact authoritative ref without changing the working tree, then read it from that ref (for example, `git fetch origin refs/heads/<branch>:refs/remotes/origin/<branch>` followed by `git show origin/<branch>:<blueprint-path>`). Record the exact version / commit read. If the authoritative revision cannot be retrieved, mark it `UNVERIFIED` and do not continue implementation based on stale assumptions.

2. **Compare only the revision delta.**
   - Compare the previous blueprint revision with the authoritative latest revision. Extract what was added, removed, strengthened, relaxed or clarified.
   - Separate explicit requirements and prohibitions from preferences, examples and open exploration. Words such as “for example”, “may”, “explore” or “not limited to” do not create mandatory implementation requirements.
   - Preserve deliberate openness. Do not invent details to fill in what the blueprint intentionally leaves undecided. Do not expand a rule beyond its stated scope (for example, a product-interface material preference does not automatically become a Logo-element requirement).

3. **Map the delta to the existing project before editing.**
   - Use targeted source searches and inspect the real components, styles, tokens, assets, interactions, states and relevant tests/docs that the changed requirements can affect.
   - Create a compact impact table:

     | Blueprint change | Existing implementation surface | Evidence / current behavior | Status | Required action |
     |---|---|---|---|---|
     | Exact changed requirement | File / component / asset | Source-backed description | Aligned / Mismatch / Not applicable / Unknown | Keep / Modify / Investigate |

   - Check every plausible affected surface within the authorized scope, including already-implemented and in-progress work. An item may be marked “Aligned” only with source evidence. Do not claim an uninspected repository or product is aligned.

4. **Align all confirmed mismatches in scope.**
   - Modify every confirmed mismatch caused by the blueprint revision, not just the newest file or the most visible example.
   - Keep already-compliant implementation unchanged. Make the smallest coherent changes needed to satisfy the new direction; do not add unrequested features, speculative effects or extra design constraints.
   - For work already in progress, retain all changes that remain compatible. Reconcile overlapping edits carefully; never discard, overwrite, reset or regenerate the agent's existing work merely because the blueprint changed.
   - If local uncommitted work conflicts with a required alignment and cannot be reconciled safely, stop only that conflicting edit, preserve the work and report the exact conflict. Do not silently choose which user's work to discard.
   - If the blueprint governs multiple repositories, inspect and align all repositories explicitly included in the task scope. For repositories not available in the current workspace, record them as pending alignment with the exact affected areas; never imply that a cross-repository review or change was completed when it was not.

5. **Verify against the revised requirements.**
   - Add or update only the relevant regression checks. For visual / interaction changes, perform the appropriate browser and viewport review; source edits alone do not prove visual alignment.
   - Revisit each impact-table row and report its final status. Keep “Unknown”, “Not verified” and “Pending in another repository” distinct from “Aligned”.
   - Run checks appropriate to the changed surfaces and exact commit. Do not reuse results from a different SHA.

### When a blueprint changes during an active task

Pause further work that depends on the changed direction long enough to refresh the authoritative blueprint and perform steps 2–4. Do not abandon the active task or discard existing design/code. Continue from the current working state after reconciling the delta. Preserve compatible work and revise only the affected, non-compliant parts.

### Required completion note

At the end of the alignment pass, record:
- Blueprint path, version and exact authoritative commit;
- The revision delta reviewed;
- Affected surfaces checked and the confirmed mismatches corrected;
- Items still unknown / not applicable / pending in another repository;
- Relevant verification results and exact SHA.

**Verification:** a blueprint change is not considered propagated merely because the agent re-read the document. It is propagated only after an evidence-based impact map is completed and every confirmed mismatch in the authorized scope is either corrected or explicitly recorded as blocked / pending.

---

## Responsibility boundary with local-ai-reliability.md

This AOS governs **agent behavior and delivery discipline**. The upcoming `local-ai-reliability.md` governs the **local model/command-classifier environment** (e.g., command-classifier timeouts that block git commits, model availability, local inference correctness). When a stop condition is triggered by classifier or model unavailability, AOS §10 says stop and report; `local-ai-reliability.md` explains what to do about the underlying environment. Do not bypass a classifier stop to force a commit; treat it as a blocker until the environment recovers.
