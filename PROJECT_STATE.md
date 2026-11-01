# ALAXEE Start — Project State Ledger

> Last checked: 2026-11-01 (Asia/Seoul) — session continuity protocol added; see Section 11 for the latest PR/CI/Preview checkpoint  
> This is a checkpoint, not a live status feed. Re-check GitHub, Cloudflare and Supabase before acting on time-sensitive fields.

## 1. Canonical project identity

- Product: **ALAXEE Start**, a personal start page / personal digital hub.
- GitHub repository: `alaxee99/Alaxee-start` (private).
- Repository URL: https://github.com/alaxee99/Alaxee-start
- Default branch: `main`.
- Deployment platform: Cloudflare Pages, Git-connected to GitHub.
- Frontend: Vue 3 + TypeScript + Vite.
- Backend/data: Supabase Auth, PostgreSQL, Row Level Security and Storage.
- CI: GitHub Actions.
- Owner workflow: remote GitHub + Cloudflare dashboard. The owner has said they do not maintain a local clone; do not assume local files exist.

## 2. Current GitHub / PR checkpoint

- Active development PR: [PR #1 — v0.4 Architecture Foundation](https://github.com/alaxee99/Alaxee-start/pull/1).
- Head branch: `docs/v0.4-architecture-foundation`.
- Do not treat a SHA copied into this file as the live branch head. Fetch the branch/PR head SHA at the start of each session; this ledger is not a live status feed.
- PR state last verified: **open, Draft, not merged**.
- Base branch: `main`.
- The branch was confirmed based on the current `main` commit at the last comparison. Re-run the comparison before rebasing, merging or making base-branch assumptions.
- Preview URL: https://docs-v0-4-architecture-found.alaxee-start.pages.dev
- Live checked 2026-11-01: PR #1 remains **open, Draft, not merged**; base `main` at `9e7d69e8721445f06e7717c4631957648ba12787`.
- Latest code SHA validated: `4a9c3eb7036a6f5abfb9a97f6807ae0e48e754f9` on `docs/v0.4-architecture-foundation`.
- CI run #258: **success** for `4a9c3eb7036a6f5abfb9a97f6807ae0e48e754f9` (unit tests, TypeScript check, Vite production build).
- Virtual QA run #159: **success**, 56 passed, 0 failed, against the exact Preview deployment for the same SHA. Bookmark drag-handle scrolling, nested wheel scroll-chaining and the Atelier decorative-label collision assertion all passed. Run: https://github.com/alaxee99/Alaxee-start/actions/runs/41300061476.
- The subsequent Project State ledger update is documentation-only; it does not change the code verified by CI #258 / Virtual QA #159.
- Visual review/sign-off is still separate from automated QA; do not call the design fully approved just because CI is green.

## 3. ChatGPT collaboration mode

- The owner prefers using **ordinary ChatGPT chats**, not the ALAXEE Start ChatGPT Project, while the Thinking button is unavailable in project chats.
- User-verified behavior on 2026-11-01: Thinking works in ordinary chats; after moving a chat into the project it becomes disabled; a newly created chat inside the project also has Thinking disabled. Root cause is **not confirmed**. Do not ask the owner to repeat mobile-app testing; mobile testing is not part of their normal desktop workflow and would require extra proxy setup.
- Do not require old conversations to be moved into a ChatGPT Project. Do not treat project memory as the canonical project database.
- Use account-wide Custom Instructions as the lightweight entry point for all ordinary chats. When ALAXEE Start is mentioned, the assistant should read `AGENTS.md` and `PROJECT_STATE.md` from GitHub before acting, provided the GitHub connection is available.
- GitHub remains the durable source of truth. If the connector is unavailable in a new chat, say so and request the minimum necessary reconnection/action; never pretend the files were read.
- Revisit ChatGPT Projects only if the owner later reports that Thinking works reliably inside project chats.

## 4. Repository-level operating documents

- `AGENTS.md`: durable repository-wide AI/engineering workflow rules, safety boundaries, evidence standards and verification expectations.
- `PROJECT_STATE.md`: this checkpoint. Dynamic GitHub/CI/deployment values must be re-verified live at session start.

## 5. Implemented v0.4 work on the development branch

### Architecture / Home dashboard

- Static, code-owned first-party module registry.
- Shared asynchronous `WidgetHost` with loading/error boundaries.
- Five existing Home sections migrated through the shared host: Hero, Weather, Search, Bookmarks and Workspace focus.
- Existing layout IDs and saved profiles are preserved through compatibility mapping.
- Unknown persisted widget IDs are retained as inert data and are not rendered by an older runtime.
- No remote widget bundle execution or arbitrary user-supplied JavaScript.

### Workspace / Settings

- Workspace configurable overview grid stores preferences in `user_settings.layout.workspaceDashboard`, separately from Home layout profiles and existing workspace favorites/recent metadata.
- Four real-data summary cards: bookmarks, pending tasks, completed tasks and recent notes.
- Supports visibility, ordering, 3/6/12-column spans, draft preview, cancel and save.
- Mobile layout collapses to two columns.
- Existing bookmark manager, Todo and Notes business surfaces remain purpose-built.
- Settings uses desktop master-detail navigation and preserves unsaved category form values.

### Cloudflare Workers Analytics (Preview-first)

- Optional Workspace card; hidden by default.
- Read-only Pages Function: `GET /api/cloudflare/metrics`.
- Validates Supabase bearer token, checks the authenticated user ID against `ALAXEE_CLOUDFLARE_OWNER_ID`, then calls Cloudflare GraphQL Workers Analytics.
- Returns bounded 24-hour requests, errors, subrequests, CPU P50/P99, source and update time.
- Cloudflare API credentials remain server-side; function does not return the token.
- GraphQL analytics are **not billing data**. Do not derive account billing or quota percentages from these metrics.
- Unit/Virtual QA tests use mocked responses and are regression coverage. Separately, the owner confirmed that live Cloudflare Workers analytics data displayed in the Preview Workspace on 2026-11-01.

## 6. Cloudflare setup state and token separation

### Runtime Analytics — Preview verified end-to-end

The Preview Pages Function requires these bindings:

| Name | Type | Status |
|---|---|---|
| `SUPABASE_URL` | Text | **Configured in Preview; mirrors `VITE_SUPABASE_URL`** |
| `SUPABASE_PUBLISHABLE_KEY` | Text | **Configured in Preview; mirrors `VITE_SUPABASE_PUBLISHABLE_KEY`** |
| `ALAXEE_CLOUDFLARE_OWNER_ID` | Text | **Configured in Preview** |
| `CLOUDFLARE_ACCOUNT_ID` | Text | **Configured in Preview** |
| `CLOUDFLARE_API_TOKEN` | Secret | **Pages API read-after-write verified as `secret_text` in Preview** |

- The owner ran the Preview-only configuration helper on 2026-11-01. Its output confirms it preserved the six existing Preview plain-text variables, added only `deployment_configs.preview.env_vars.CLOUDFLARE_API_TOKEN` as `secret_text`, omitted Production `env_vars` from the PATCH, then read back and confirmed the Preview Secret and the pre-existing Production Secret remained present.
- The Cloudflare Dashboard currently presents one Pages Settings → Variables and Secrets surface to this owner. The deployment list labels deployments as Production or Preview, but that does not imply separate environment tabs inside the Settings screen. Do not instruct the owner to look for a Preview tab that is not visible in their UI.
- For this project, Preview scoping was configured through the Cloudflare Pages project API. The operation targeted `deployment_configs.preview.env_vars`, preserved existing Preview values and both `fail_open` settings, and did not send Production `env_vars`.
- The runtime token is a dedicated token with **Account → Account Analytics → Read** only. It is not the Pages configuration administration token.
- The temporary diagnostic token used **Account → Cloudflare Pages → Read** to inspect names/types and deployment snapshots. It is not stored in the project.
- Keep the Analytics token only as a Pages Preview Secret named `CLOUDFLARE_API_TOKEN`; never place it in source, GitHub source files, chat, browser storage or any `VITE_*` variable.
- The existing Production Secret remains in the Production project configuration, but this integration is only validated on the Preview deployment. Production code, deployment settings, database, RLS and DNS were not changed.
- **Owner verification on 2026-11-01:** after the Preview-only Secret was added and the Preview branch redeployed at commit `b1a96187c0b03e22d2d0368bfa10873d5e518802`, the owner signed in to the Preview site, enabled the Cloudflare Workers overview card and confirmed that real Workers analytics data displayed. This is an owner-observed end-to-end success; no token value was exposed.
- Unit/Virtual QA fixtures remain mocked. They do not replace the separate live owner verification.
- Cloudflare GraphQL analytics describe observed traffic/runtime metrics, **not billable usage**. Never derive plan quotas or billing percentages from these counts.

### Token purposes

| Token | Scope | Purpose |
|---|---|---|
| Pages administration | Account → Cloudflare Pages → Edit | Preview project configuration update |
| Pages diagnostic | Account → Cloudflare Pages → Read | Read-only project/deployment diagnostics; temporary |
| Workers Analytics runtime | Account → Account Analytics → Read | Runtime GraphQL query from the Pages Function |

Never request token values in chat. Local helper scripts must use hidden PowerShell prompts and must not print values.

## 7. Data protection / production boundaries

- Production branch is configured as `main` in Cloudflare Pages (last user-provided dashboard reading).
- Legacy site `alaxee.cc` must remain unchanged unless separately authorized.
- No production Worker, Production Pages variables, DNS, production DB schema or RLS policy changes are authorized by the v0.4 work recorded here.
- Keep owner-only external analytics behind server-side authorization.
- Never place privileged tokens in source code, GitHub files, chat, browser storage or `VITE_*` variables.

## 8. Current unresolved items

1. Complete manual visual review for desktop/tablet/mobile across visual presets. Automated screenshots and passing geometry assertions are not owner sign-off.
2. Keep Cloudflare Analytics under Preview observation. Live owner-authenticated data was confirmed; do not promote or configure Production without separate authorization.

## 9. Working rules

- Read `AGENTS.md` before project work.
- Re-check the live GitHub state before relying on the SHAs, PR state, CI status or deployment URLs above.
- Use the connected GitHub integration for remote work; do not tell the owner to clone the repo unless local execution is genuinely necessary.
- Keep changes on a non-production branch and in a Draft PR until explicitly approved.
- Do not merge PR #1 or change Production without explicit authorization.

## 11. Latest session checkpoint — 2026-11-01 (Asia/Seoul)

> This section supersedes older branch/PR/check status values above wherever they differ. Re-check live GitHub before acting.

### Product work in progress

- Active visual experiment PR: [PR #4 — Preview-only Home material recipes](https://github.com/alaxee99/Alaxee-start/pull/4).
- Feature branch: \`feat/home-material-recipe-preview\`.
- Exact head SHA: \`bff4fa0c04bfd132f9116c5888bb05e2279bc9eb\` (verify live before use).
- PR #4 is **open, Draft, not merged**, based on \`docs/v0.4-architecture-foundation\`.
- Exact Cloudflare Preview: https://5cf98300.alaxee-start.pages.dev
- Cloudflare Pages deployment for \`bff4fa0\`: **success**. The Preview check identifies the same short SHA.
- CI run [#41311412704](https://github.com/alaxee99/Alaxee-start/actions/runs/41311412704): **success** — 188/188 unit tests passed; TypeScript check and Vite production build passed.
- Virtual QA run [#41311412740](https://github.com/alaxee99/Alaxee-start/actions/runs/41311412740): **failure** — 56 passed, 10 failed. Artifact: \`virtual-qa-172\` (artifact ID \`13085324120\`).
  - Nine material experiment cases fail at the text-token assertion because the test expects normalized \`rgb(...)\` values but the CSS custom property returns the authored hex string (e.g. expected \`rgb(43, 39, 35)\`, received \`#2b2723\`). This is a test expectation mismatch to correct; do not change the intended palette merely to satisfy normalization assumptions.
  - One additional existing Home command-palette keyboard-navigation test fails: after ArrowUp, the first option remains \`aria-selected="false"\`. Root cause is not yet established; investigate independently rather than assuming it is caused by the material CSS.
  - The QA run did successfully resolve the exact Preview URL and verify that its build SHA matched the PR head before running browser tests.
- Next implementation action: correct the material QA color-token assertion, then isolate and investigate the command-palette keyboard-selection failure; rerun CI and Virtual QA against the new exact head SHA and inspect screenshot artifacts before asking for visual sign-off.
- Do not call PR #4 accepted until the exact-head CI and Virtual QA both pass and the owner has reviewed the visual direction.

### Live repository topology at this checkpoint

- \`main\`: \`9e7d69e8721445f06e7717c4631957648ba12787\` (unchanged).
- PR #1: open Draft to \`main\`; its development branch is \`docs/v0.4-architecture-foundation\`. This branch now contains the session continuity protocol addition in \`AGENTS.md\`; fetch its live head SHA and checks before further work.
- PR #2: open Draft, branch \`design/experience-theme-roadmap\`, base \`docs/v0.4-architecture-foundation\`.
- PR #3: open Draft, branch \`fix/mobile-navigation-and-visual-fixtures\`, base \`docs/v0.4-architecture-foundation\`; its last verified exact-head CI and Virtual QA at \`94b89361f6b9d70a67d0121cddfa7fe1db189813\` were successful.
- PR #4: open Draft, branch \`feat/home-material-recipe-preview\`, base \`docs/v0.4-architecture-foundation\`; latest QA state and next action are recorded above.
- All PR states and head SHAs are volatile; query GitHub live rather than assuming these values remain current.

### Automatic continuity policy

- Durable automatic recovery and checkpointing rules are now defined in repository \`AGENTS.md\` under **Session continuity and automatic checkpointing**.
- \`AGENTS.md\` is the stable operating contract; this \`PROJECT_STATE.md\` is the compact, replaceable project checkpoint; PR descriptions hold task-specific acceptance criteria.
- New conversations should automatically read both root files and verify live GitHub/CI/Preview state before continuing. The owner should not have to repeat setup instructions or paste a handoff prompt.
- Checkpoint only at material implementation/validation/state changes; do not create a commit for every chat message.
- No secrets, account credentials, private user data, or conversation transcripts belong in these files.
- Keep all work on non-production branches and in Draft PRs. No merge, main, Production, DNS, production database, RLS or legacy \`alaxee.cc\` changes are authorized.

## 12. PR #4 — latest Home material Preview checkpoint (2026-11-01, Asia/Seoul)

> This section supersedes the earlier PR #4 values in Section 11. Verify live status before acting.

- PR: [#4 — Preview-only Home material recipes](https://github.com/alaxee99/Alaxee-start/pull/4), open and Draft; do not merge.
- Branch: \`feat/home-material-recipe-preview\`.
- Latest feature commit at this checkpoint: \`15b7ecfd556e29ab1de2508ee4eb8048f0166610\`.
- This commit corrects the three recipe text-token assertions to compare the CSS custom-property hex values that the browser actually returns. It does not alter palette colors or application behavior.
- The previous exact-head CI run on \`bff4fa0c04bfd132f9116c5888bb05e2279bc9eb\` passed 188/188 unit tests plus TypeScript and Vite build.
- The previous exact-head Virtual QA on \`bff4fa0c04bfd132f9116c5888bb05e2279bc9eb\` failed: 56 passed, 10 failed. Nine failures were the material color-token format mismatch now corrected in commit \`15b7ecf\`. One remaining failure was command-palette keyboard navigation: after ArrowUp the first option did not return to \`aria-selected="true"\`; root cause remains unverified.
- Cloudflare Preview for the previous head \`bff4fa0\` succeeded at https://5cf98300.alaxee-start.pages.dev. The new head \`15b7ecf\` must receive its own successful Preview and exact-SHA check before browser review.
- **Validation for \`15b7ecf\`:** pending at checkpoint; do not carry forward the previous commit's CI/QA results.
- Next action: verify the exact-head Cloudflare/CI/Virtual QA runs. If the command-palette failure repeats, investigate the keyboard-selection behavior or correct the flaky test based on trace evidence; do not silently omit the failing check.
- The new root \`AGENTS.md\` automatic recovery/checkpoint protocol and root \`PROJECT_STATE.md\` state ledger are synchronized from the base development branch to avoid an unresolved merge conflict. Keep them synchronized when material checkpoint updates are made.
- PR #4 remains Draft pending exact-head checks, screenshot review and owner visual feedback. No main, merge, Production, DNS, database, RLS or legacy-site change is authorized.
