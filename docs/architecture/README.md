# ALAXEE v0.4 — Architecture Foundation

> Status: Design baseline  
> Scope: Architecture and migration plan only. No production code or database schema changes are included in this phase.

## 1. Product direction

ALAXEE is a **Personal Digital Hub**: a personal workspace that connects tools, services, data and AI through a consistent identity, permission model and interaction system.

The product is not intended to replace specialist products such as dedicated note-taking, monitoring or workflow tools. Its job is to provide a coherent place to access them, surface useful state, and connect selected data and actions.

Core principles:

1. **Preserve the working product.** Existing capabilities and user data are the starting point, not disposable prototypes.
2. **Light core, explicit contracts.** The core owns module discovery, lifecycle, layout, permissions boundaries and shared UI conventions. Feature modules own their business logic.
3. **A module is not necessarily a widget.** A module can expose a route, commands, search, events, status, one or more widgets, or a combination. Not every screen should be converted into a card.
4. **Built-in first, third-party later.** The first runtime uses trusted, statically bundled first-party modules. Do not execute arbitrary user-supplied JavaScript.
5. **Cloud and local can coexist.** Supabase remains the current source of truth. Local-first behavior will be introduced incrementally, beginning with cache/offline capture and an explicit sync queue.
6. **External services remain external.** Independent sub-services (for example a clipboard service) may have their own host and UI while integrating through shared identity, APIs and workspace widgets.
7. **Security is part of the contract.** User-scoped access, RLS, least-privilege credentials, input validation, safe network requests and failure isolation are mandatory.

## 2. Repository baseline inspected

Repository: `alaxee99/Alaxee-start`  
Default branch: `main`  
Inspected main commit: `9e7d69e8721445f06e7717c4631957648ba12787`  
Latest observed CI run for that commit: completed successfully.

Relevant existing implementation:

| Area | Current implementation | Architecture implication |
|---|---|---|
| App shell | `src/App.vue` | Owns global navigation, account shell, command palette and quick-action modal |
| Home dashboard | `src/pages/HomePage.vue` | Owns the configurable start-page layout and currently renders five built-in widget-like sections |
| Workspace | `src/pages/WorkspacePage.vue` | Owns bookmark, todo and note management; keep it as business UI for now |
| Layout model | `src/lib/layout.ts` | Versioned layout profiles, visibility, ordering and span values already exist |
| Command palette | `src/components/CommandPalette.vue` | Already searches bookmarks, todos and notes and supports keyboard navigation/actions |
| Quick capture actions | `src/components/QuickActionModal.vue` | Already creates bookmarks, todos and notes without navigating away |
| Auth | `src/stores/auth.ts`, `src/lib/supabase.ts` | Existing Supabase authentication boundary |
| User data | Supabase tables and RLS | Existing user isolation must remain intact |
| Preferences | `user_settings.layout` JSONB | Currently holds multiple preference namespaces; treat updates as merge operations |

### Important baseline observations

- The customizable dashboard is currently implemented in `HomePage.vue`, not `WorkspacePage.vue`. The first Widget Runtime should therefore evolve the Home dashboard. The Workspace page remains the management surface for existing user records.
- Existing dashboard sections are fixed IDs: `hero`, `weather`, `search`, `bookmarks`, and `workspace`. The layout model supports three templates, visibility, order, density and spans of 4/6/8/12.
- The command palette and quick-action modal already cover much of the proposed Command Palette / Quick Capture concept. Extend them through providers; do not replace them.
- Current layout and visual/workspace preferences share the `user_settings.layout` JSONB document. Any new preference write must preserve unrelated keys. Do not add another large nested payload without a documented namespace and merge tests.
- Repository release metadata is inconsistent at the inspected revision: `package.json` reports `0.1.1`, `CHANGELOG.md` contains `1.0.1`, and `RELEASE-NOTES.md` describes `1.0`. Resolve the release/version policy before publishing a new application version. Do not infer the stable baseline from the package version alone.

## 2.1 Implementation status (2026-10-31)

The first runtime proof has been implemented on the v0.4 development branch:

- Static first-party module registry is in place.
- `WidgetHost.vue` supports local async loading, loading/error UI and child render-error capture.
- All five existing Home dashboard sections (Hero, Weather, Search, Bookmarks and Workspace focus) are now code-registered modules with asynchronously loaded widget components.
- `HomePage.vue` renders the dashboard through one generic `WidgetHost` path; it no longer contains a per-widget rendering branch.
- Search-provider persistence and weather data-fetching/city preference logic remain in the HomePage business layer.
- A `layoutKey` compatibility mapping preserves existing layout IDs, profiles, ordering, visibility, density and spans without a data migration.
- Workspace's first configurable overview is limited to its four existing real-data summary cards (bookmarks, pending tasks, completed tasks, notes). Visibility, ordering and 3/6/12-column spans are saved independently under `user_settings.layout.workspaceDashboard`.
- The Workspace overview namespace is merged with the current JSONB document; Home layout profiles and the existing `workspace` favorites/recent-bookmark metadata are preserved. No table, RLS or SQL migration is introduced.
- Workspace's bookmark manager, task list and notes editor remain purpose-built business surfaces; they are not forcibly converted into generic widgets.
- External service indicators (Cloudflare usage, service health, cloud clipboard and short links) are not shown until a real, server-mediated integration exists.
- Existing glass-panel styling and global visual/motion preferences remain the source of truth.

CI has passed for the first Search migration and the Search + Weather migration. Desktop/mobile visual regression still requires manual browser review before this branch is considered ready to merge.

## 3. Architecture decision summary

| Decision | v0.4 direction |
|---|---|
| Module registry | Static, code-owned registry |
| Widget loading | Vue async components using local dynamic imports |
| Third-party code | Not supported by the first runtime |
| Widget isolation | Component boundary, error handling, scoped/shared design tokens; no remote iframe execution in v0.4 |
| Layout | Preserve current layout model and add a compatibility adapter |
| Grid library | Do not add one before a behavior gap is proven; prototype CSS Grid first, then evaluate Vue 3-compatible options if freeform resizing is required |
| Widget persistence | First evaluate a versioned, namespaced preference payload; no new table in the foundation phase |
| Data access | Feature services remain responsible for data access; widgets receive narrow context/capabilities |
| Status | Separate runtime health from the health of the external service being observed |
| Events and notifications | Define compatible contracts now; implement storage/delivery in a later phase |
| Credentials | No secrets in browser storage or VITE_ variables; server-side Worker secrets/proxies for external credentials |
| Local-first | Incremental migration; no full data-layer rewrite |

## 4. v0.4 work packages

### WP0 — Baseline and compatibility

- Record the inspected main commit and the currently accepted release baseline.
- Resolve the version metadata inconsistency.
- Preserve existing layout profiles and all user preference namespaces.
- Add regression tests before refactoring dashboard rendering.

### WP1 — Module Contract v1

- Define module identity and API version.
- Define optional capabilities: route, commands, search provider, widgets, status provider and event declarations.
- Define the WidgetContext boundary.
- Define runtime state separately from service state.
- Keep the registry code-owned and statically bundled.

### WP2 — Widget Runtime foundation

- Introduce a small registry and a single WidgetHost.
- Load widget components lazily.
- Provide consistent loading, empty, stale and error UI.
- Isolate a failing widget from sibling widgets.
- Support refresh and unmount lifecycle.
- Keep the current Home dashboard visually and behaviorally compatible.

### WP3 — First migration proof

Migrate one existing dashboard section at a time rather than rebuilding the page. Start with a simple section (for example Search), then migrate a data-bearing section (for example Weather) after the host contract is proven.

Acceptance requires that the existing layout templates, order, visibility, responsive behavior and persistence continue to work.

### WP4 — Status contract proof

- Report widget runtime health independently from the status of a monitored service.
- Attach timestamps and freshness limits to every status report.
- Use `unknown` or `stale` when the collector cannot confirm current health.
- Do not let a healthy widget imply a healthy external service.

## 5. Explicit non-goals for v0.4

- No third-party widget marketplace.
- No low-code widget editor.
- No arbitrary Custom API URL proxy.
- No iframe execution of externally supplied widget bundles.
- No conversion of every existing page into a widget.
- No new notification delivery channels.
- No full automation/workflow engine.
- No full local-first rewrite or CRDT introduction.
- No SSO provider implementation.
- No production database migration unless a demonstrated requirement cannot be met with the existing schema.

## 6. Definition of done

The architecture foundation is accepted when:

1. A widget can be registered without adding another large conditional branch to `HomePage.vue`.
2. A widget component loads asynchronously and can fail without breaking sibling widgets.
3. The host exposes a narrow, typed context rather than unrestricted global application internals.
4. Runtime errors and external service health are reported as different concepts.
5. Existing users retain their saved layout and preference data.
6. Existing Command Palette and Quick Action behavior remains intact.
7. RLS and account isolation are not weakened.
8. Typecheck, unit tests and production build pass in CI.
9. The first widget migration is reversible and does not require a database migration.

## 7. Related specifications

- [Module Contract v1](./module-contract-v1.md)
- [Widget Runtime design](./widget-runtime-design.md)
- [Architecture decisions](./decisions/ADR-0001-widget-runtime.md)
- [Visual system and effects research](../visual/visual-system-and-effects.md)
- [Performance baseline and optimisation plan](./performance-baseline.md)


## 8. Implementation checkpoint — 2026-10-31

The first five dashboard widgets now run through the shared WidgetHost. The dashboard registry is also the source of widget titles and layout-key validation; the existing three layout profiles keep their explicit order, visibility and spans. New registered widgets receive their declared default span and remain hidden by default unless a layout opts them in.

Unknown widget IDs in persisted layout data are retained as inert settings and are not rendered by an older runtime. This avoids destructive data loss during a future downgrade.

The Home dashboard now keeps each widget's computed props separate. The one-second clock update invalidates the Hero props without recreating the other four widgets' props objects.

Automated verification on the current implementation commit:
- 143 automated tests passed.
- TypeScript typecheck passed.
- Vite production build passed.

This is still a first-party static registry, not a remote plugin marketplace or arbitrary-code runtime. Browser visual comparison is a separate acceptance gate and remains pending.


## 9. Layout and performance checkpoint — 2026-10-31

The dashboard grid now uses content-driven widget heights instead of stretching all cards to the tallest item in a row. Shortcut cards use an auto-filling grid with a minimum card width, so adding more shortcuts changes the number of columns without requiring a hand-authored breakpoint for every count.

Initial settings reads are shared between the app shell and Home through a short-lived, per-account request cache. The cache expires quickly and is invalidated after successful settings writes. Weather refresh for a saved city now runs after core Home settings have been applied and no longer delays Home initialisation.

Private wallpaper storage and signed URLs are unchanged. Theme and preset preferences are applied before waiting for the signed image URL; the previous account's wallpaper is cleared when the active account changes.

See [Performance baseline](./performance-baseline.md) for the observed request path, safe optimisations and the measurements still required. No browser performance score is claimed yet.
