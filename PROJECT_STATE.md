# ALAXEE Start — Project State Ledger

> Last checked: 2026-11-01 (Asia/Seoul)  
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
- Live checked 2026-11-01: PR #1 remains **open, Draft, not merged**; base `main` at `9e7d69e8721445f06e7717c4631957648ba12787`; latest branch head before this feature fix: `0d179cbcc3518750eca82c44b7045e6390fd6c26`.
- CI run #251: **success** for `0d179cbcc3518750eca82c44b7045e6390fd6c26`.
- Virtual QA run #153: **failed** for `dbdaf6b6abbbc975c050b687169c41676404f15f`. 54 tests passed, 1 failed: the known `visual preset and motion gallery captures deterministic candidates` assertion found `.workspace-teaser` editorial labels overlapping live Home content. The newly added bookmark drag-handle/wheel test **passed**. Run: https://github.com/alaxee99/Alaxee-start/actions/runs/41273441331; artifact contains screenshot/trace. This visual failure is unrelated to the Cloudflare Analytics binding diagnostic.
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
- Automated tests use mocked responses. They do **not** prove live Cloudflare account connectivity.

## 6. Cloudflare setup state and token separation

### Pages configuration administration token

- User reported creating and copying a custom Cloudflare API token after being instructed to use the narrowly scoped `Cloudflare Pages: Edit` permission for Pages project configuration.
- Token value has not been shared in chat. Do not request it.
- Actual token permissions and a successful API call have **not** been independently verified.
- This administrative token is only for changing the Pages project configuration. It is not the runtime analytics token.

### Runtime analytics Preview configuration (user-reported complete; live API verification pending)

The Preview Pages Function requires these Preview bindings/variables:

| Name | Type | Status |
|---|---|---|
| `SUPABASE_URL` | Text | **User confirms configured in Preview; value mirrored from `VITE_SUPABASE_URL`** |
| `SUPABASE_PUBLISHABLE_KEY` | Text | **User confirms configured in Preview; value mirrored from `VITE_SUPABASE_PUBLISHABLE_KEY`** |
| `ALAXEE_CLOUDFLARE_OWNER_ID` | Text | **User confirms configured in Preview** |
| `CLOUDFLARE_ACCOUNT_ID` | Text | **User confirms configured in Preview** |
| `CLOUDFLARE_API_TOKEN` | Secret | **User confirms saved as encrypted Preview Secret; token value is not inspectable here** |

- User-reported result from `ALAXEE-Preview-Configure-v4.ps1` on 2026-11-01: Cloudflare PATCH accepted and read-after-write checks passed; the two existing Preview `VITE_*` variables were preserved; Preview `fail_open=True`; Production `fail_open` remained `True`; the full API-visible Production configuration fingerprint was unchanged.
- The v4 PATCH body omitted Production `env_vars`, bindings and all other Production fields. The script compared every Production field returned by the API. Cloudflare masks some secret values, so those masked values cannot be independently inspected from the GET response. Treat the detailed result as **user-reported execution output**, not an independent Cloudflare-side audit.
- The four non-secret runtime variables are now confirmed by the user as present in Preview. `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` mirror the existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`; the original `VITE_*` frontend variables were retained and must not be removed.
- The user confirmed that the separate token scoped to `Account → Account Analytics → Read` is saved as the encrypted Preview Secret `CLOUDFLARE_API_TOKEN`. Token value and exact Dashboard binding cannot be independently inspected through the GitHub connector.
- The runtime `CLOUDFLARE_API_TOKEN` must be a **separate** token scoped to `Account → Account Analytics → Read` only. The Pages configuration administration token with `Pages: Edit` is not interchangeable with the Analytics Read token.
- Keep this runtime token only as a **Preview Secret** named `CLOUDFLARE_API_TOKEN`; never place it in source, chat, frontend variables or Production.
- The Preview deployment checked by Virtual QA #151 matched code SHA `c2f296e9062c5916d0cb70ddb98661092f241d5d`, but it ran before the latest user-reported completion of the remaining Preview bindings. This ledger-only commit is intended to trigger a fresh branch Preview so the runtime can load the complete configuration.
- The owner reports that all five Preview variables are present and that the Cloudflare card still displays `Cloudflare 尚未完成服务端连接配置。` after the refreshed Preview. The current API collapses missing server bindings into one generic `not_configured` response, so the specific missing binding is not yet identifiable from the UI.
- The latest diagnostic response identified only `CLOUDFLARE_API_TOKEN` as missing in the live Pages Function runtime, despite the owner's report that it was saved. This means the secret is not reaching this Preview Function; it does not indicate that the token itself has invalid permissions. Confirm that it is attached as an encrypted Secret to the exact Pages project `alaxee-start` under the Preview environment, then redeploy. A real owner-authenticated response from `GET /api/cloudflare/metrics` remains unverified.
- Follow-up read-only diagnostic on 2026-11-01: a temporary `Pages Read` token was verified active and successfully read the `alaxee-start` Pages project and recent Preview deployments. The API response reported `CLOUDFLARE_API_TOKEN: NOT FOUND` in the project's Preview configuration. The owner has now reported re-saving the Analytics Read token as the `CLOUDFLARE_API_TOKEN` Preview Secret in the Pages project. This is user-reported; it has not yet been independently re-read from the API. Trigger a new non-production Preview deployment, then verify the exact deployment SHA and make a real owner-authenticated `GET /api/cloudflare/metrics` request. Do not expose or log secret values.
- Follow-up diagnostic v3 on 2026-11-01: the Cloudflare API read-only script enumerated environment variable names and types from the Pages project. It conclusively showed `CLOUDFLARE_API_TOKEN` as `secret_text` in `deployment_configs.production.env_vars`, absent from `deployment_configs.preview.env_vars`, and absent from the latest Preview deployment snapshot. This is the current verified configuration state based on the user's diagnostic output. The user reports the Dashboard has one Settings → Variables and Secrets area and does not show an obvious Preview selector; previous instructions claiming a separate Preview tab or a particular selector location were inaccurate/unverified and must not be repeated. Current official Pages secret docs describe Settings → Variables and Secrets → Add → Encrypt → Save, but do not clearly describe how the environment is chosen. Prefer a narrowly scoped Pages API PATCH to `deployment_configs.preview.env_vars` if the user chooses that route; preserve all existing Preview variables, do not include `production.env_vars` in the PATCH, and preserve the existing `fail_open` values. Require a Pages Edit token and the separate Account Analytics Read token only in a local script; never request tokens in chat. Verify the Preview name/type by read-after-write, trigger a new Preview deployment, and then test a real owner-authenticated `/api/cloudflare/metrics` call.
- Do not configure Production while validating this integration.

## 7. Data protection / production boundaries

- Production branch is configured as `main` in Cloudflare Pages (last user-provided dashboard reading).
- Legacy site `alaxee.cc` must remain unchanged unless separately authorized.
- No production Worker, Production Pages variables, DNS, production DB schema or RLS policy changes are authorized by the v0.4 work recorded here.
- Keep owner-only external analytics behind server-side authorization.
- Never place privileged tokens in source code, GitHub files, chat, browser storage or `VITE_*` variables.

## 8. Current unresolved items

1. Verify the new `missingBindings` diagnostic against the live Preview and complete a real owner-authenticated Cloudflare response.
2. Inspect the Virtual QA #152 screenshot/trace and resolve the `.workspace-teaser` decorative-label overlap without weakening the assertion unless evidence proves it to be a false positive.
3. Verify scroll chaining from bookmark cards and todo priority selects after replacing nested `overscroll-behavior: contain` with normal scroll chaining; preserve drag sorting from the explicit handle only.
4. Complete manual browser visual review for desktop/tablet/mobile and keep this ledger synchronized with live branch, PR, CI and deployment state.

## 9. Working rules

- Read `AGENTS.md` before project work.
- Re-check the live GitHub state before relying on the SHAs, PR state, CI status or deployment URLs above.
- Use the connected GitHub integration for remote work; do not tell the owner to clone the repo unless local execution is genuinely necessary.
- Keep changes on a non-production branch and in a Draft PR until explicitly approved.
- Do not merge PR #1 or change Production without explicit authorization.
