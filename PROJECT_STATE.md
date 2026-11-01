# ALAXEE Start — Project State Ledger

> Last checked: 2026-11-01 (Asia/Seoul) — live Cloudflare Preview analytics verified by owner  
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

## 10. Home material recipe Preview experiment (2026-11-01)

- Working branch: `feat/home-material-recipe-preview`.
- Base branch: `docs/v0.4-architecture-foundation`; keep the resulting PR Draft and do not merge without owner approval.
- Purpose: implement the first, reversible Home-only material comparison step from the Theme / Material / Composition contract. This is an experiment, not a final brand/theme decision.
- The shared material stylesheet now exposes semantic Primary, Secondary, Interactive, Inset and Overlay roles. The default semantic values alias the existing glass tokens so the six existing persisted visual preset IDs remain unchanged.
- Three Preview-only Home recipes are available: `paper-board` (BOARD), `print-flat` (FOLIO) and `instrument` (STATION). They are selected only by `?alaxee-material=<id>` on a project-owned `*.alaxee-start.pages.dev/` Preview URL. Production domains, other routes, unknown IDs and duplicate parameters are rejected.
- Recipe IDs are not added to `VISUAL_PRESET_IDS` or `user_settings.layout.visual`. The entrypoint only adds/removes a transient HTML data attribute; no local storage, Supabase, database, RLS or account preference writes are made.
- Scope is deliberately limited to Home surfaces/background/typography/controls. Existing widget order, saved layout, modules, data behavior and permissions are unchanged. Reduced-motion handling remains respected.
- Added unit coverage for Preview host/path/query allowlisting, transient-only behavior, persisted preset compatibility and semantic material tokens.
- Added unauthenticated Virtual QA screenshots for BOARD / FOLIO / STATION at 1440px, 390px and 320px, plus a normal Preview baseline check. Screenshots use a dedicated unauthenticated browser project; no private user bookmarks, Todo or Notes are included.
- **Validation status at checkpoint:** source edits are committed on the working branch; CI, Pages Preview, browser QA and screenshot review are pending until the exact branch head is checked. Passing build/QA and owner visual approval must be recorded separately.
- No PR merge, main-branch change, Production configuration/deployment, DNS, Supabase schema, RLS or legacy `alaxee.cc` change is included or authorized by this experiment.
