# AGENTS.md — ALAXEE Start Engineering Rules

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
