# ALAXEE Start — CI / Virtual QA / Preview Runbook

> Status: v1.0 — operations orchestration layer.
> Scope: this document says **when** to run CI, Virtual QA, and Preview checks and **how to tie each result to an exact identifier**. It does not restate the Playwright technical details in `docs/qa/virtual-qa.md` (read it before running E2E) and does not restate the hard safety boundaries in the root `AGENTS.md` (which remain authoritative).

## Identity rules (apply before every report)

Every operational report separates four identifiers that are **not interchangeable**. Never fold one into another:

- **PR head SHA** — the head commit of the Draft PR (source of truth for the change).
- **Workflow merge SHA** — the SHA a CI workflow ran against. CI is authoritative only for the commit it ran on.
- **Preview marker SHA** — the `CF_PAGES_COMMIT_SHA` embedded in the live Preview (`meta[name="alaxee-build-sha"]`); must match the PR head or the Preview is stale.
- **Run ID** — the CI / Virtual QA run identifier, bound to exactly one workflow merge SHA.

A success is valid only when PR head SHA == workflow merge SHA == Preview marker SHA and the Run ID points at that merge. Any mismatch downgrades that result to `UNVERIFIED`.

## 1. Git branch / PR / SHA review — trigger: any start / any recovery

1. `git branch --show-current`; `git rev-parse HEAD`.
2. Confirm the branch is the authorized non-production branch (default `docs/v0.4-architecture-foundation`; push updates Draft PR #1).
3. Compare PR head SHA with the workflow merge SHA and the Preview marker SHA.
4. **main/base drift check**: if `main` or the PR base has advanced past the PR head's merge base, note the drift. **Do not rebase, merge, force-push, or otherwise update the branch.** Flag it as a blocker and let the owner decide.

- **Verification**: branch + head + PR head + base drift recorded; one mismatch stops the turn.
- **Authorization**: only authorized branch pushes; `main`, `--force`, rebase, merge, draft-ready never without explicit owner authorization.

## 2. CI run and failure diagnosis — trigger: push / pre-commit local check

1. Identify the CI run whose workflow merge SHA equals the current head. Prefer checking **Check Runs** (the CI result set) and confirm its SHA binding before trusting it.
2. On failure: name the failing test, link it to the exact commit, and classify the cause as real failure vs. classifier / model timeout (do not invent a cause).
3. Re-run only with explicit authorization or via the PR's own trigger.

- **Verification**: Run ID + workflow merge SHA + failing test named.
- **Authorization**: CI is never merged; re-running requires authorization.

## 3. Virtual QA — trigger: UI / navigation / persistence / auth-boundary change

1. Confirm the Virtual QA workflow ran on the **same commit** as the change (`CF_PAGES_COMMIT_SHA` marker must match the PR head).
2. Run the test command and the report command locally:
   - `npm run qa:e2e` — the actual test run.
   - `npm run qa:report` — the **local** command to open the HTML report; it is not how CI reports.
3. CI instead serves its report through **workflow artifacts**; do not assume a local report reflects CI.
4. Review visual-candidate screenshots at the same browser/OS/viewport before any baseline update. CI must never automatically rewrite or bless snapshots.

- **Verification**: VQA run ID == change head SHA; stale Preview => `UNVERIFIED`.
- **Authorization**: running VQA needs no authorization; approving a visual baseline requires manual owner review.

## 4. Cloudflare Preview correspondence — trigger: any Preview-dependent verification

1. Resolve the branch alias URL for `docs/v0.4-architecture-foundation`.
2. Resolve the **deployment-specific Preview URL** that CI targets.
3. Confirm the alias / deployment URL serves the PR head SHA (Preview marker SHA match).
4. Use the **deployment-specific URL** for CI; `PLAYWRIGHT_BASE_URL` for local runs may use the branch alias.

- **Verification**: Preview URL + serving SHA recorded together.
- **Authorization**: DNS / production Cloudflare settings never touched.

## 5. Stale Preview detection — trigger: every visual-review read

- The Preview serves a commit != current head => stale.
- Virtual QA ran on a commit != current head => stale.
- A stale Preview or stale CI/QA is `UNVERIFIED`; do not draw conclusions from it. Wait for a fresh deployment, then re-measure.

## 6. Validation capability boundaries

| Check | Proves | Does NOT prove |
|---|---|---|
| CI | Build + unit tests pass on the merge SHA | Deployment success |
| Virtual QA | Browser behavior on the branch Preview | Visual approval |
| Preview | Reachable runtime at a SHA | Production |
| Visual review | Human-approved layout at the correct viewport | CI snapshot auto-approval |

- A source edit, passing build, passing CI, successful Preview deployment, Virtual QA pass, and owner visual approval are **separate milestones**. Report each independently; never carry success across a different SHA.

## 7. PROJECT_STATE checkpoint update rules

- **Trigger**: feature completion; branch / PR / PR head / base / deployment / Preview change; CI or Virtual QA pass or fail (with diagnosis); blocker, security boundary, or next-action change; owner likely to continue in a different session.
- **Content**: Last checked / Goal / Canonical state (default-branch SHA + active branch/PR head) / Completed / Validation (each result bound to an exact SHA with linked run/Preview) / Failures (test names or causes) / Next action / Safety boundary.
- **Branch rule**: while the integration branch is active, maintain a single ledger on that branch only; feature PR branches must not edit or copy it; never write to `main`.
- **Commit discipline**: batch one completed unit into one checkpoint commit; never commit per message. Pending is a valid checkpoint (with run ID + full SHA), not a poll target.

## 8. Task interruption and verification recovery

1. Re-read root `AGENTS.md` and `PROJECT_STATE.md`.
2. Re-verify live facts: branch/PR/base/head SHA, CI/Virtual QA for that exact SHA, matching Preview.
3. Resolve conflicts: live evidence > current checkpoint > conversation memory.
4. Continue from the first unfinished action. A brief "continue" from the owner must make this possible without re-typing context.
5. A pending CI/Preview/QA with its Run ID and full SHA is a valid checkpoint; do not block on a long poll.
