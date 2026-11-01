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


## 12. Product direction reset — 2026-11-01 (Asia/Seoul)

> This section supersedes the earlier theme-exploration direction and PR #2 / PR #4 next actions above. Live GitHub facts were checked during this session.

### Owner decision

- Stop the current theme-design and material-recipe exploration. The owner judged the concepts distinctive but not visually successful, and does not want the project to remain blocked at theme ideation.
- The active visual target is now **one canonical translucent glass / frosted-glass baseline**.
- Improve the existing glass visual language before considering additional themes. Do not create more theme candidates, material recipes, or parallel visual directions during this phase.
- Treat overall visual quality as a real acceptance requirement, not as a claim that can be satisfied by passing CSS assertions. Use real Preview screenshots and owner review.
- Preserve existing visual preset identifiers and stored preference compatibility. Do not delete legacy options or migrate user preferences as part of this direction reset.
- The one-theme baseline is the development target for this phase; whether old theme choices should later be hidden or retired is not yet decided.

### Current implementation baseline and evidence

- PR #1 remains the active v0.4 development foundation: open, Draft, not merged; base `main`; current head `c3730e383661116df25a00bcd332acae2999032c`.
- `src/styles/visual-materials.css` on that head retains the shared `--alaxee-glass-*` translucent surface system. The shared glass baseline has not been replaced by PR #4's recipes.
- CI run [#41312151175](https://github.com/alaxee99/Alaxee-start/actions/runs/41312151175): success for exact head `c3730e3…`.
- Chromium Virtual QA run [#41312151143](https://github.com/alaxee99/Alaxee-start/actions/runs/41312151143): success for exact head `c3730e3…`; screenshot artifact `virtual-qa-175` (artifact ID `13086290672`) includes Home at 1440 / 390 / 320 widths and existing visual-preset captures.
- Cloudflare Pages Preview check for the same exact SHA: success; immutable Preview `https://bc5004e3.alaxee-start.pages.dev`; branch Preview `https://docs-v0-4-architecture-found.alaxee-start.pages.dev`.
- These checks prove the current foundation builds and passes its automated browser suite. They are not owner visual approval of the overall aesthetic.

### Theme experiment workstreams paused

- PR #2 is open Draft, not merged, head `9c83303d67b2168042517e3a7aec65c452768d7b`; its title/body now identify it as paused and retained for research reference only.
- PR #4 is open Draft, not merged, head `bd836a28f3e975c0b984d2de8640ae160e9e6492`; its title/body now identify it as a paused experiment reference. It remains `mergeable=false`; do not merge or extend it.
- PR #4's latest exact head has no verified CI / Virtual QA result in the checks inspected during this session. Earlier failures recorded above remain historical and must not be relabelled as results for the current head.
- No experiment was promoted to the default experience. No database, RLS, production, DNS or persisted visual preference was changed.

### New visual-quality working rules

1. **One reference direction:** the established translucent glass language, not a family of new themes.
2. **Improve composition before decoration:** review focal hierarchy, balance, content density, whitespace, alignment and responsive rhythm before adding effects.
3. **Treat glass as a restrained material system:** consistent translucency, blur, edge/highlight, depth and readable contrast; avoid stacked glass-on-glass panels, heavy borders, excessive glow or competing background effects.
4. **Typography and contrast are part of aesthetics:** labels, secondary text, headings and actions must be legible and have a clear hierarchy.
5. **No speculative redesign from code alone:** each meaningful visual batch must be reviewed in the matching Cloudflare Preview screenshots, including desktop and mobile; owner visual feedback remains a separate acceptance gate.
6. **Keep each iteration small:** change one coherent visual issue at a time, compare against the same baseline fixtures and viewport sizes, and keep a clear rollback path.

### Next action

- Start a new non-production Draft PR from the current v0.4 development head for a focused **Home glass-baseline quality pass**.
- First audit the existing Home screenshots and glass token usage, identify the highest-impact composition/material issues, and propose a small measurable implementation batch. Do not implement new themes or change stored preset compatibility.
- Continue checking desktop and mobile Preview screenshots. Ask the owner only for the visual judgement that cannot be inferred reliably from source or automated tests.

### Safety

- PR #1 remains Draft. PR #2 and PR #4 remain open Draft and paused.
- Do not close or merge any PR, change `main`, deploy Production, alter DNS, change database/RLS, or modify legacy `alaxee.cc` without explicit owner authorization.


## 13. Glass baseline implementation — 2026-11-01 (Asia/Seoul)

> This section supersedes Section 12's “next action” after the glass-baseline PR was opened. Dynamic SHAs and checks must be re-read live after each commit.

### Product decision

- The active visual target is the existing default Aurora translucent-glass baseline. No additional theme or material direction is being designed in this phase.
- Improve the existing page's hierarchy, spacing, glass depth, typography, contrast and responsive balance in small reviewable batches.
- Keep the six existing persisted preset identifiers and saved user preferences compatible. No migration or forced account-level preset rewrite is part of this PR.

### Paused workstreams

- PR #2: open Draft, renamed and marked paused research reference; no theme proposal approved.
- PR #4: open Draft, renamed and marked paused material experiment; not mergeable at last check; no BOARD / FOLIO / STATION recipe approved.
- Do not close, merge, extend or promote either paused workstream without owner direction.

### New implementation PR

- PR #5: [Focus appearance settings on the glass baseline](https://github.com/alaxee99/Alaxee-start/pull/5).
- Branch: `feat/home-glass-baseline`; base: `docs/v0.4-architecture-foundation`.
- Before this checkpoint update, the feature head was `b3c5bbdbf24a406246e385bfb34058a7f11ff0e1`; this checkpoint commit itself advances the branch, so re-fetch the exact PR head before relying on any SHA or check result.
- Implemented:
  - Aurora is the only first-tier preset shown in Appearance settings.
  - The other five preset IDs remain in a collapsed “other saved themes” section; it auto-opens when an account's currently saved preference is not Aurora.
  - No change to preset IDs, default preference, preference normalization or storage format.
  - Single primary preset card uses a deliberate single-column feature layout.
  - Visual-system documentation and regression assertions now describe the one-glass-baseline phase.
- No Home widget layout, glass material values, wallpaper, database, RLS, Production, DNS or legacy-site changes are included in this first batch.

### Validation workflow repair

- The previous v0.4 development branch workflows listened only for PRs targeting `main` / `develop`, so PR #5 received no CI or Virtual QA run initially.
- Synced the already-tested workflow changes from PR #3 onto the v0.4 development branch:
  - CI now also listens for PRs targeting `docs/v0.4-architecture-foundation`.
  - Virtual QA now resolves the immutable Cloudflare Preview URL from the exact commit's successful Cloudflare check and verifies the embedded build SHA before running Chromium.
  - Virtual QA uses `checks: read` only.
- Development branch workflow commits: CI `4d02720bff02b1d31248ccce916a30a47fde33f8`; Virtual QA `c31e907333c1c4d2452ded707276d02705fc7c08`.
- On exact development head `c31e907…`, CI run #277 completed successfully. Virtual QA run #177 and Cloudflare Pages deployment were still in progress at last inspection.
- PR #5's exact pre-checkpoint head `b3c5bbd…`: CI run #279 completed successfully; Virtual QA run #179 and Cloudflare Pages deployment were still in progress at last inspection. This is not visual acceptance.

### Current next action

- Re-fetch PR #5's exact head and verify the latest CI, Cloudflare Preview and Virtual QA all correspond to that same SHA.
- Inspect the Preview screenshot for Appearance settings at desktop/mobile sizes. Then proceed to the first small Home glass-composition polish batch based on the actual Home Preview screenshots.
- Keep PR #5 Draft until automated verification and the owner's visual review are complete.

### Safety

- PR #1, #2, #3, #4 and #5 remain Draft/open; nothing has been merged.
- Do not alter `main`, Production, DNS, database/RLS, or `alaxee.cc` without explicit authorization.
