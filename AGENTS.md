# AGENTS.md — ALAXEE Digital Hub Engineering Rules

This file is the repository-level operating contract for AI agents and contributors. It is intentionally durable and must be read before making project changes.

## Required startup procedure

1. Read this file and `PROJECT_STATE.md` before planning or editing.
2. Inspect the live GitHub repository state. At minimum verify:
   - current default branch and latest `main` commit;
   - current working branch and its latest commit;
   - relevant open PR state (open/closed, draft/ready, base/head SHA);
   - latest CI and Virtual QA results for the exact head SHA;
   - current Preview URL/deployment when relevant.
3. Treat the repository as the canonical record for project facts. Conversation summaries and model memory are pointers, not proof of current state.
4. If a required fact cannot be checked, label it **unverified**. Never turn assumptions into facts.
5. Use the connected GitHub integration for remote repository inspection and edits when available. Do not assume the owner has a local clone. Ask for local setup only when the task genuinely requires local execution or browser/device access.
6. Before platform instructions, inspect the current official documentation and the actual configuration/API shape. Do not invent UI controls or rely on stale interface memory.

## Evidence and reporting

- Distinguish **verified**, **user-reported**, **inferred**, and **not yet verified** information.
- A successful source edit is not a successful build. A successful build is not a successful deployment. A Preview deployment is not a Production deployment.
- Never describe mocked QA fixtures as live provider data.
- After each meaningful change, report exact files/paths, branch, commit SHA, checks run, results, and any remaining manual verification.
- Do not claim a production change unless it was explicitly authorized and independently verified.
- Prefer a small, durable progress update over long periods of silent work. Do not ask the user to repeat facts already present in the repository or verified history.

## Change-control and environment safety

- The default branch is `main`; Cloudflare Pages production follows the production branch configured in Cloudflare.
- Develop on a dedicated non-production branch and use a PR. Keep a PR Draft until its acceptance criteria and required visual review are complete.
- Never merge a PR, push to `main`, mark a Draft PR ready, alter production settings, deploy production, change DNS, modify the production database, or change RLS policies without explicit user authorization.
- Keep the legacy site `alaxee.cc` unchanged unless the user explicitly authorizes a separately planned migration.
- Prefer read-only inspection before consequential operations. State impact and rollback approach before any risky or irreversible change.
- Do not silently overwrite existing files or user changes. Fetch the current file and inspect its SHA/content before updating.

## Secrets, credentials, and external services

- Never request or accept passwords, API tokens, private keys, service-role keys, database credentials, or recovery codes in chat.
- Never commit secrets or put privileged credentials into `VITE_*` variables, browser storage, source code, issue comments, logs, screenshots, or project files.
- Supabase browser configuration may use only the project URL and Publishable key. Server-only credentials must stay server-side.
- Cloudflare Pages Function secrets are server-side only. Keep analytics access restricted to the configured owner and return only the minimum required metrics.
- **Two Cloudflare token purposes must not be confused:**
  1. Pages configuration administration: a narrowly scoped `Cloudflare Pages: Edit` token, used only for the Pages project configuration API.
  2. Runtime Workers Analytics: a separate token with `Account → Account Analytics → Read` only, stored as a Pages Preview Secret named `CLOUDFLARE_API_TOKEN`.
  The Pages Edit token is not the runtime analytics token and must never be stored as the runtime token.
- Configure the Workers Analytics integration in **Preview only** until separately approved. Do not add or change Production variables while testing.
- Do not derive billing/quota percentages from GraphQL Workers Analytics request counts. Label those metrics as traffic/runtime analytics, not billing.

## Architecture guardrails

- Preserve the working product and existing private user data. Treat current schema, RLS, auth and stored preference formats as compatibility boundaries.
- Keep the v0.4 module registry statically bundled and code-owned. Do not execute arbitrary user-supplied JavaScript or remote widget bundles.
- Use local Vue async components through the shared WidgetHost contract. Avoid new one-off rendering branches in HomePage.
- Keep feature business logic in its module/service boundary. Do not convert every page into a widget merely for uniformity.
- Preserve all unrelated keys when updating the Supabase `user_settings.layout` JSONB document. Use namespaced, merge-based preference updates.
- Runtime health and the health of an external monitored service are separate states. Missing/uncertain data must be `unknown` or `stale`, never fabricated as healthy.
- Any external integration must have a server-side credential boundary, owner/authorization check, input validation, bounded response shape, timeout and safe error handling.
- Visual effects must be sourced and inspected. Check original demo/source, dependencies, license, performance, accessibility, compatibility and maintainability before integration. Do not invent a claimed effect implementation.

## Verification expectations

Before considering a change complete:

1. Run or verify the relevant unit tests.
2. Run TypeScript typecheck and production build when code or types change.
3. Run the relevant Playwright/Virtual QA checks when UI, navigation, persistence, responsive behavior or auth boundaries change.
4. Verify the exact Preview deployment and commit marker for browser review; a stale preview is not valid evidence.
5. Review screenshots at the intended viewport when visual layout changes. Automated assertions do not equal visual approval.
6. Check security/data isolation for auth, RLS, storage, credential or external-service changes.
7. Update `PROJECT_STATE.md` when architecture, branch/PR, deployments, integrations, validation or next actions materially change.

## Communication and workflow

- Work in small, coherent phases. Explain the next action before asking the user to perform it.
- Ask only for information or actions that cannot be safely obtained through available connected tools.
- Prefer text confirmation over repeated screenshots. Request a screenshot only when the exact UI state materially affects the next step.
- For platform UI instructions, give one verified step at a time and avoid guessing labels/locations.
- Do not promise background work or a future result. Complete the available work in the current turn and clearly state what remains.

## Project state

Read [PROJECT_STATE.md](./PROJECT_STATE.md) for the latest known project checkpoint. Re-verify time-sensitive facts before acting; the state file is a checkpoint, not a substitute for live checks.

## Session continuity and automatic checkpointing

The owner should not need to remember a special phrase, repeat project background, or manually ask for a handoff summary.

### Automatic session recovery

Whenever ALAXEE Digital Hub is mentioned (formerly ALAXEE Start) and GitHub access is available:

1. Read the repository-root \`AGENTS.md\` and \`PROJECT_STATE.md\` from the active development context before proposing or changing project work.
2. Re-check live GitHub facts that can change: default branch/main SHA, active development branch SHA, related PR states and exact head SHAs, CI/Virtual QA results for those exact SHAs, and the matching Cloudflare Preview deployment when relevant.
3. Treat \`PROJECT_STATE.md\` as a compact recovery checkpoint, not as a transcript or a substitute for live GitHub state.
4. Resolve conflicts in this order: live GitHub/platform evidence > current \`PROJECT_STATE.md\` checkpoint > conversation history/model memory.
5. Do not ask the owner to repeat information already present in the repository or verifiable through connected tools. If GitHub access is unavailable, say which checks could not be performed and do not pretend the session was restored.

### Incremental execution without unnecessary user handoffs

- Break complex work into small, independently verifiable phases. Keep each phase focused on one coherent result and its relevant checks.
- Prefer one or two related repository/API inspection or edit steps before reporting a checkpoint. Avoid broad, repeated dumps of the same repository data.
- Send a concise user-visible progress update before long tool sequences and whenever useful evidence becomes available; do not leave the owner without an update for an extended period.
- Do not force the owner to type “continue” between routine phases. Continue automatically when the next action is safe, within the request, and does not require a decision or elevated authorization.
- Pause and ask only when a decision materially changes product direction, data/security scope, spending, permissions, or an irreversible operation.
- A source edit, passing build, Preview deployment, Virtual QA pass, and owner visual approval are separate milestones. Report each independently.

### When to update PROJECT_STATE.md

Update the state ledger on the active non-production development branch when a material project event occurs, including:

- a feature or coherent implementation phase is completed;
- a branch, PR, PR head SHA, base SHA, deployment or Preview URL changes;
- CI/Virtual QA succeeds or fails, including a useful failure diagnosis;
- a blocker, product decision, security boundary or next action changes;
- the owner is likely to continue the work in a different conversation.

Do not create a commit for every conversational message or trivial inspection. Batch related checkpoint changes into a compact update. When code is being developed on a feature branch, record the working branch and update the relevant state there; keep shared repository operating rules in this \`AGENTS.md\`.

### Required checkpoint format

Keep \`PROJECT_STATE.md\` concise and structured. At minimum, a current checkpoint should identify:

- **Last checked:** date/time and timezone.
- **Goal:** the active product outcome, in one or two sentences.
- **Canonical state:** default branch/main SHA and active branch/PR/head SHA.
- **Completed:** only work supported by repository evidence.
- **Validation:** CI, Preview deployment and Virtual QA result, each tied to an exact SHA and linked run/Preview.
- **Failures/blockers:** failing test names or causes, unresolved questions, and what has not been verified.
- **Next action:** one concrete, executable step.
- **Safety boundary:** any operation explicitly not authorized, such as merge, Production, DNS, database or RLS changes.

Prefer links and exact identifiers over long prose. Remove or supersede stale checkpoint values when a newer verified state replaces them. Never preserve a stale “success” label after a later run fails.

### Context limits and interruption recovery

- Do not claim to know the exact remaining context window or predict a disconnect unless that information is explicitly available.
- Do not claim that a running tool/task will continue in the background. Work stops when the current execution stops.
- For long-running work, create durable checkpoints at meaningful phase boundaries rather than attempting a huge one-turn handoff at the end.
- If a conversation disconnects or a new conversation starts, automatically re-run the startup recovery checks above. Use the latest checkpoint plus live GitHub/CI/Preview state to resume from the first unfinished action.
- The owner should be able to start a new chat with a brief request such as “ALAXEE Digital Hub，继续” (the former name “ALAXEE Start” is also understood); this is a convenience, not a required magic phrase.
- A checkpoint restores the verified project state and next action, not every sentence or transient thought from the prior conversation. Never promise 100% transcript reconstruction.

### Cross-conversation consistency

- Repository rules belong in \`AGENTS.md\`; live progress belongs in \`PROJECT_STATE.md\`; one-off task requirements belong in the relevant PR/issue description.
- Do not put secrets, personal account data, private user content, tokens, passwords or session credentials into either file.
- Do not place routine checkpoints on \`main\`. Write to the active non-production branch and keep changes in the existing or a new Draft PR as appropriate.
- Never merge a PR, change \`main\`, deploy or configure Production, alter DNS, modify production data or RLS without explicit owner authorization.


## Short-turn execution and step-level checkpoint discipline

The owner has experienced repeated long-response connection interruptions. Optimize for recoverable progress, not for completing the largest possible amount in one reply.

1. **One bounded work unit per response.** For multi-step work, state the immediate objective briefly, then complete at most one independently verifiable unit: one focused inspection, one coherent edit, or one verification pass. Do not chain an entire audit → implementation → CI → Virtual QA → screenshot review pipeline into one long response.
2. **Checkpoint after every unit.** Immediately after a unit succeeds, fails, becomes blocked, or is left pending, write a compact `PROJECT_STATE.md` checkpoint before starting a different unit. Record the result and the single next action. “One unit” means a meaningful, independently verifiable piece of work, not every read-only API call.
3. **Do not wait on long CI/QA inside one response.** Start or observe the required workflow, confirm the workflow belongs to the expected full commit SHA, and make at most one useful status check during that response. If it is still running, record the run ID, workflow, exact SHA, current stage and matching Preview state, then return. On the next user message, resume by checking that exact run; do not repeatedly poll or restart it.
4. **Keep progress messages compact and useful.** Before a long tool sequence, state the one immediate goal. Report a durable result as soon as supported. At the end of the response state exactly one next action. Do not provide broad repeated audits, large raw data dumps, speculative redesigns or filler status messages.
5. **Resume from the checkpoint, not from memory.** On “ALAXEE Digital Hub，继续”, “ALAXEE Start，继续”, or an equivalent request, re-read the current root `AGENTS.md` and `PROJECT_STATE.md`, then verify live branch/PR/head/check/Preview facts. Continue from the first unfinished action without asking the owner to repeat context.
6. **One authoritative shared checkpoint.** Maintain `PROJECT_STATE.md` on exactly one designated, non-production integration branch. The designation is valid only while that branch is demonstrably active and aligned with the current project base. If its PR is merged/closed or the branch has diverged from the current `main`, treat it as historical: do not continue writing checkpoints there. Create a successor integration branch from the latest `main`, open a Draft PR, and designate that branch before the next checkpoint. Feature PR branches must not edit or copy the shared file; record their branch, PR and full head SHA in the designated integration checkpoint. Never write checkpoints to `main`.
7. **Checkpoint commit and SHA discipline.** Batch the state update for one completed unit into one checkpoint commit. After that commit, re-fetch the integration branch / PR head because the checkpoint commit advances its SHA and triggers its own checks. Never carry a CI, Preview or QA success forward from a different SHA.
8. **Pending is a valid checkpoint.** When CI, Preview or Virtual QA remains pending, mark it pending with its run ID and full SHA. Do not keep the user waiting for a long poll sequence; end the response after saving the checkpoint so the next interaction can resume.
9. **Be honest about control limits.** These rules reduce the amount of work in one response and make recovery more reliable; they do not control model-internal reasoning time, prevent every platform disconnect, or create background execution. Never claim otherwise.

## Local Claude Code + Git publication workflow

This section applies to owner-authorized coding tasks performed in the local VS Code Claude Code extension with an Ollama-served model. The owner verified that this repository's root `AGENTS.md` is loaded by Claude Code through `/context`. The current model reported by the owner on 2026-11-04 is `claude-Ornith-1.5-35B-A3B.Q4_K_M_Fixed:latest`; model selection may change and must not be inferred from this file.

### Default development target

- PR #1 was merged on 2026-11-06. Its former branch `docs/v0.4-architecture-foundation` is historical and has diverged from the current `main`; do not use it as the default coding or checkpoint branch.
- For a task with an explicit authorized branch, use that branch. Otherwise do not infer a coding branch: use a task-specific branch only when the task prompt supplies its branch/base or the owner explicitly authorizes isolated work. Keep implementation work in a Draft PR. The designated shared-checkpoint branch is documentation-only and must not be used as an application-code branch.
- Never commit or push to `main`.
- Do not create a new branch or PR automatically. Use a separate feature branch only when the task prompt gives the exact branch and base, or the owner explicitly requests isolation.

### Required task lifecycle

For an implementation task (not a read-only inspection):

1. Before editing, confirm the repository root, current branch, upstream, and `git status --short`. Confirm the branch is the task-authorized non-production branch and the working tree is clean. If there are uncommitted changes, a branch mismatch, missing/incorrect upstream, or divergence, stop and report; do not stash, reset, rebase, checkout over work, or force-push.
2. Implement only the bounded task in the prompt. Do not expand scope or modify `AGENTS.md` / `PROJECT_STATE.md` unless the prompt specifically asks for an operating-document change.
3. Before publication, inspect the complete `git diff` and `git status`; run `git diff --check`; check that no credentials, secrets, local environment files, generated artifacts, or unrelated changes are staged.
4. Run the task's required tests and relevant project checks. **Only when the required checks pass and the diff is within scope**, stage only the intended paths, create one clearly named commit for the completed work unit, then perform a normal push to the authorized branch (for the default integration branch: `git push origin docs/v0.4-architecture-foundation`).
5. After push, report the exact branch, full commit SHA, changed paths, commands/tests and results, and whether the push succeeded. The owner / ChatGPT will independently inspect the exact remote SHA and then decide the next task.

### Stop conditions and prohibited actions

- If tests fail, the diff contains unrelated changes/secrets, Git reports conflicts/divergence, push is rejected, the current branch/upstream is unexpected, or Claude Code's permission/classifier blocks a command, stop and report. Do not bypass the control, broaden permissions, retry with a destructive alternative, or claim the upload succeeded.
- Do not use `--force`, `--force-with-lease`, reset, rebase, or amend to resolve publication problems unless a separate task explicitly authorizes a reviewed recovery procedure.
- Do not merge PRs, mark a Draft PR ready, create/close PRs, push to `main`, or change Production, DNS, database/schema, RLS, Cloudflare Production settings, or legacy `alaxee.cc`.
- Read-only analysis tasks must remain read-only: no file edits, commits, or pushes.
- A successful local test or commit is not remote review. Stop after the push report and wait for owner / ChatGPT review before starting another implementation task.

## Design Proposal, Adversarial Review and Evidence Validation

This rule governs every task with a real architecture, interaction, visual, performance, data-model or product-direction trade-off. Do not turn it into a ceremony every simple task must run through. Choose checks appropriate to the task's risk: higher risk and wider impact demand deeper validation; a small read-only task does not need the full review. But critical decisions must always pass adversarial review and evidence.

The intent is to prevent an Agent from proving only why its plan is good. The Agent must also actively find where the plan is wrong, where it can fail, and how to verify and lower the risk. The Agent must not blindly agree with the owner or another model to please them; judge from project evidence, report problems, and offer actionable fixes.

### A. Understand the problem before proposing a plan

Before designing, make explicit:
- What problem the owner actually wants solved;
- What result is wanted at the end;
- Which product requirements and constraints already exist;
- What must not change;
- How success is judged;
- What is explicitly out of scope for this task.

Never start designing from a single requirement sentence alone.
- Detail / templates: docs/engineering/agent-operating-standard.md

### B. Investigate project evidence first

Read real code, type definitions, data structures, component relationships, persistence and API logic, tests and project documents before proposing. Distinguish:
- Facts proven from source or live run results;
- Inferences drawn from that evidence;
- Unverified assumptions;
- Items the owner must provide or confirm.

Cite specific files, functions, types and line ranges. Never fabricate existing features, interfaces, data fields, test results or system behavior.
- Detail / templates: docs/engineering/agent-operating-standard.md

### C. Consider at least one real alternative

For tasks with real architectural or product trade-offs, consider at least one genuinely viable alternative. If an alternative is clearly unworkable, say why; do not invent fake options to fill a quota.
- Detail / templates: docs/engineering/agent-operating-standard.md

### D. Actively refute your own plan (the most important step)

Before submitting any important plan, run one independent reverse review. Ask not "what is good about this plan" but where it is wrong, where it can fail, and how to lower the risk.

1. Which premises may be wrong?
2. What capability already exists that was ignored?
3. Will this break existing functionality or a user's data?
4. Are old and new compatible? Failed upgrade, rollback, downgrade?
5. Partial write, duplicate submit, network drop, concurrency?
6. Unknown, old, or malformed data? Expired login, missing permission, timeout, empty or error?
7. New performance cost? Mobile, narrow screen, keyboard, accessibility affected?
8. Simpler, lower-risk implementation? Unnecessary abstraction or dependency?

Find concrete counterexamples and failure modes. If problems are found, fix the plan first, then present the recommendation.
- Detail / templates: docs/engineering/agent-operating-standard.md

### E. Prove the key design choices

Choose evidence by task type. Use existing tests, static checks, live run results and browser checks. Distinguish clearly between: work actually performed; analysis done through source; and tests only proposed but not yet run. A logical deduction is not a passing test.
- Detail / templates: docs/engineering/agent-operating-standard.md

### F. Visual work must respect actual rendering capability

Never claim a visual effect was verified without actually viewing it at the matching viewport. A screenshot is required before sign-off; a CSS edit is not the same as completing visual design.
- Detail / templates: docs/engineering/agent-operating-standard.md

### G. Include an executable validation plan

Build concrete test scenarios (normal, boundary, empty, malformed, old-version, save-interruption, rollback/downgrade, permission-failure, narrow/mobile) and state which tests exist, which must be added, and which require manual review. Never claim a verification that has not been done.
- Detail / templates: docs/engineering/agent-operating-standard.md

### H. End with a self-review table

Before submitting, form at least a concise review table with columns: original design choice, potential counterexample/failure, fix or mitigation, current evidence/verification status. If any critical risk is unresolved, list it as a blocker; do not describe the plan as mature; give the minimal feasible next step.
- Detail / templates: docs/engineering/agent-operating-standard.md

### I. Output format for important plans

A plan should use the standard ten-point output format documented in agent-operating-standard.md: understanding, evidence, alternatives/trade-offs, recommendation, scope, compatibility/rollback/self-refutation/validation/unresolved-risks, and the single next action.

### J. Keep plans and implementation under separate control

When the owner asks for a plan, architecture advice or a design review:
- Submit only the plan;
- Do not modify application source;
- Do not commit or push;
- Do not begin implementation on your own.

Only begin implementation after the owner explicitly authorizes it, then follow the development rules. If the owner has already asked to implement directly, a brief design review may run first, then the plan is followed without pointless repeated confirmation.
