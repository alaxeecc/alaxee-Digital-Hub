# ALAXEE Widget Runtime — Design and Migration Plan

## 1. Goal

Introduce a small, first-party Widget Runtime that evolves the current configurable Home dashboard without replacing it.

The runtime should make adding a dashboard widget a registry-and-component task, not another large conditional branch in `HomePage.vue`.

It is not a third-party plugin sandbox or a general micro-frontend platform.

## 2. Current dashboard behavior to preserve

The current dashboard implementation is centered in `src/pages/HomePage.vue` and `src/lib/layout.ts`.

Existing widget-like sections:

- `hero` — time and greeting;
- `weather` — weather and forecast;
- `search` — search form;
- `bookmarks` — shortcut grid;
- `workspace` — selected todos and pinned notes.

Existing layout features include:

- balanced, minimal and dashboard profiles;
- visibility toggles;
- drag ordering;
- spans 4, 6, 8 and 12;
- comfortable/compact density;
- persistence in the user's settings.

All of these are compatibility requirements. The first runtime must not force users to rebuild their dashboard.

## 3. Proposed code organization

Start with a small set of new folders and leave current files in place until an individual migration is ready.

The shared `core` layer has a **narrow, single responsibility**: it defines only the **generic span/density types and their validation helpers**, plus the registry/runtime contracts. It must **not** become a place to move page logic. Home and Workspace each keep their own:

- `template` definitions and `activeTemplate` selection;
- widget `label`s;
- page-specific `widget` semantics, data logic and rendering.

The directory names below are a **proposal, not a requirement to move all current source files immediately**, and they must not be used as justification for a large directory migration:
src/
  core/
    modules/
      contract.ts          # Module and capability types
      registry.ts          # Static first-party module registry
    widgets/
      WidgetHost.vue       # Common host, loading/error boundaries
      runtime.ts           # Resolve, validate and load widget definitions
      instance.ts          # Instance/config normalization
      status.ts            # Runtime and service status types
  modules/
    core/
      search/
        manifest.ts
        SearchWidget.vue
      weather/
        manifest.ts
        WeatherWidget.vue
    workspace/
      bookmarks/
      todos/
      notes/
  pages/
    HomePage.vue           # Gradually delegates sections to WidgetHost
    WorkspacePage.vue      # Existing management UI remains
```

The directory names are a proposal, not a requirement to move all current source files immediately. First extract one widget and prove the boundary; migrate other components only when doing so reduces coupling.

## 4. Registry shape

The initial registry is a static TypeScript object. It is the allowlist of executable code.

```ts
import type { ModuleDefinition } from './contract'

export const moduleRegistry: readonly ModuleDefinition[] = [
  // First-party module definitions only.
]
```

A widget's loader must use a local import path known at build time:

```ts
load: () => import('../../modules/core/search/SearchWidget.vue')
```

Do not support:

- user-supplied component URLs;
- remote JavaScript bundles;
- arbitrary eval/function construction;
- package installation from a client-side marketplace;
- unrestricted iframe embedding.

This keeps the first runtime auditable and compatible with a static Vite + Cloudflare Pages deployment.

## 5. Widget host responsibilities

**Scope of §5 — keep the two render paths separate.**

- **Home**: widgets in `HomePage.vue` that are rendered through the **static registry** and the **`WidgetHost`**. These are the asynchronous, registry-loaded widgets this runtime targets.
- **Workspace**: the `WorkspacePage.vue` overview **summary cards are rendered directly in the page**; they are **not** asynchronous registry widgets and do **not** currently go through `WidgetHost`.

`WidgetHost` is **not** a prerequisite to introduce Workspace layout templates. Migrating the Workspace summary cards into `WidgetHost` is **not** a requirement of this v1 and must not be listed as such.

- resolve module/widget IDs;
- check API and config versions;
- lazy-load the local Vue component;
- expose a narrow context;
- display loading, unsupported, stale and error states;
- isolate component exceptions;
- apply shared styles and common actions;
- coordinate suspend/unmount cleanup;
- report runtime state to the dashboard-level status collector.

A widget owns:

- its own data presentation;
- its own feature-specific request logic or service calls;
- validation of its settings;
- refresh behavior within the host's limits;
- service-health reports when it actually monitors an external object.

The host must not become a universal data-fetching engine.

## 6. Layout strategy

Do not replace the existing layout model in the first implementation.

Recommended approach:

1. Keep current profile IDs and the current `DashboardLayout` fields.
2. Introduce a normalization adapter that maps existing `WidgetId` records to registered widget definitions.
3. Add new widgets through a versioned dashboard-widget namespace.
4. Preserve unknown IDs during reads so removed/temporarily unavailable widgets do not destroy user preferences.
5. Keep order and span semantics initially.
6. Prototype CSS Grid with the existing spans. Evaluate a Vue 3-compatible grid library only if an actual requirement (freeform x/y placement, collision handling, true resize handles) cannot be implemented cleanly.
7. Do not assume Vue 2's `vue-grid-layout` package is suitable for this Vue 3 application. Any candidate library must be checked for Vue 3 support, maintenance activity, license, keyboard accessibility, mobile behavior and bundle impact before adoption.

**Shared span primitive domain.** Define one shared primitive span set of `3 | 4 | 6 | 8 | 12`. Each page keeps only its current supported subset and must not widen the other:

- **Workspace**: `3 | 6 | 12` (current).
- **Home**: `4 | 6 | 8 | 12` (current).

**Do not map legacy Workspace span `3` to span `4`.** In the existing 12-column desktop Workspace grid, span `3` is 25% while span `4` is 33.33%; converting it changes existing user layouts and contradicts the no-loss compatibility claim. Preserve old profile IDs, order, visibility, density, and unknown widget IDs. Unknown IDs stay inert during reads and migration but must never be dropped.

## 7. Visual integration

The existing home page already has a deliberate visual system: glass surfaces, translucent panels, ambient background layers, four visual presets, user wallpapers, adjustable overlay/blur, and three motion modes.

The Widget Runtime must preserve and reuse this system:

- Keep the global ambient background and wallpaper layer owned by the App shell.
- Let widgets inherit theme and visual preset CSS variables from the document root.
- Reuse `.glass-panel` and existing controls instead of creating a second widget-specific design language.
- Keep host loading/error UI visually consistent with the current glass surfaces.
- Ensure motion honors `:root[data-motion='subtle']`, `:root[data-motion='off']` and the operating system's reduced-motion preference.
- Treat new WebGL, particle, fluid and other visual effects as a separate evidence-based design workstream. Inspect original source, live demo, dependencies, license, compatibility, mobile behavior and performance before adoption. Effects are opt-in/progressive enhancements, never required for basic widget usability.

Do not replace or flatten the existing visual direction into generic dashboard cards during the runtime migration.

## 8. Persistence strategy

### Foundation phase: no new table

The existing `user_settings.layout` JSONB document is already used for multiple preference concerns. Before adding widget instances:

- document its current namespaces;
- centralize read/merge/write behavior;
- ensure one preference writer cannot overwrite another namespace;
- add round-trip and migration tests;
- add a dedicated `widgetRuntime` namespace only when the instance model is implemented.

**Two independent namespaces for Workspace.** The Workspace layout must not be written into the legacy structure. Maintain two sibling keys under `user_settings.layout`:

1. **`workspaceDashboardProfiles`** — v2 templates, the `activeTemplate` and version metadata.
2. **`workspaceDashboard`** — always the **v1-compatible** projection of the current layout, so legacy clients can keep reading and editing the current layout.

The `widgetRuntime` key is a future concept for widget-runtime instances; it must **not** be used to stand in for `workspaceDashboardProfiles`.

**Illustrative shape (proposal, not an immediate database change; keys are placeholders for the eventual merge-based preference writer):**

```ts
{
  // Home layout profiles, visual preferences and other root namespaces remain intact
  workspaceDashboard: {
    // v1-compatible projection of the ACTIVE template
    version: 1,
    widgets: [ /* current layout as legacy clients expect it */ ]
  },
  workspaceDashboardProfiles: {
    version: 2,
    activeTemplate: 'balanced',
    templates: {
      balanced: { /* v2 definition for the active template */ },
      analytics: { /* v2 definition; Cloudflare Analytics hidden by default */ },
      minimal:   { /* code-owned default */ },
      dashboard: { /* code-owned default */ }
    }
  }
}
```

**Read / write rules (must be stated for every implementation of this section):**

- **A. v1 -> v2 initial migration.** Copy the **current, complete** Workspace custom layout into the `balanced` profile **unchanged**, including span `3`, order, visibility, and unknown IDs. Do not rebuild or normalize it.
- **B. Other built-in templates.** Seed from the **documented, code-owned defaults** listed in this document. Do not rebuild them from the user's current custom layout.
- **C. Analytics.** In ordinary default templates, the Cloudflare Analytics card is **hidden by default**. Any explicit Analytics setting the user previously enabled must be **preserved during migration**; Analytics is shown only under the `analytics` template or when the user explicitly enables it. Never open Analytics as a side effect of migration.
- **D. New-version writes.** The v2 profile and the v1 projection must be updated together through the **same merge-based preference writer**, preserving every other root namespace in `layout` (Home profiles, `favorites`, etc.). Never write the Workspace v2 template directly into the legacy structure.
- **E. Downgrade, then re-upgrade.** A legacy client understands and modifies only `workspaceDashboard` and is unaware of `workspaceDashboardProfiles`. The new client must recognize whether the legacy client modified the v1 projection, and may record a `last-projected` snapshot or an equivalent reliable check. If the legacy client modified the projection, **deterministically reconcile** that modification into the current active template while preserving the other, non-selected templates. If the reconciliation cannot be done safely, **report a conflict and never silently overwrite**. A legacy write must never delete `workspaceDashboardProfiles`.
- **F. Rollback.** A legacy client can still read `workspaceDashboard`. The whole flow requires **no new database table and no schema/RLS change**.

### When a separate table becomes justified

Consider `user_widget_instances` only when one or more real requirements need relational operations, independent RLS policies, high-volume instance queries, sharing/catalog support, or concurrency patterns that no longer fit the settings document.

Any future table requires a SQL migration, generated type updates, RLS policies, account A/B isolation tests, backup/restore coverage and rollback instructions.

Do not create `widget_definitions` or a user-editable code registry table for the built-in-only runtime. Code definitions belong in the application bundle until third-party distribution is a real supported feature.

## 9. Error and health isolation

Keep two state stores/concepts distinct:

- **Runtime health**: component import failure, render exception, configuration error, request timeout or stale data.
- **Subject/service health**: the external service or resource being observed.

Examples:

- GitHub API 401 -> widget runtime may be able to render an authorization warning; monitored workflow state is `unknown`, not `down`.
- HTTP monitor timeout -> subject may be `down` only after the monitor's policy confirms it; otherwise `unknown`.
- Stale Cloudflare billing data -> show last update time; do not describe it as real-time spend.
- Component import failure -> runtime `error`; it says nothing about the health of Cloudflare/GitHub.

A successful component render is never proof that the observed service is healthy.

## 10. Refresh and performance

- Default to manual refresh or conservative per-widget intervals.
- Do not create one timer per rendered item without lifecycle cleanup.
- Pause optional polling for hidden/unmounted widgets.
- Apply request timeouts and cancellation.
- Cache results only where semantics and user isolation are clear.
- Bound response sizes and result counts.
- Avoid continuous writes of transient widget state to Supabase.
- Measure initial bundle size and render cost before enabling many widgets.

## 11. Security boundaries

- Browser code contains only public Supabase client configuration.
- Secrets remain in Cloudflare Worker Secrets or an appropriately protected server-side store.
- Each Worker validates the user's Supabase access token and scopes the requested account/resource.
- Worker routes must validate IDs and allowed operations server-side; never trust a user-supplied account ID as authorization.
- Any generic URL fetch feature is deferred until SSRF protections are implemented.
- A third-party iframe would need a separate origin, restrictive sandbox flags, a narrow postMessage protocol and explicit capability grants. This is a future marketplace design, not part of the v1 built-in runtime.

## 12. Migration sequence

### Step 1 — Contract and tests

Add contract types, registry types, normalization tests and status semantics. No UI migration yet.

### Step 2 — Host shell

Add `WidgetHost.vue` with a test fixture and loading/error handling. Verify sibling isolation.

### Step 3 — First low-risk section (implemented)

Search is extracted into `src/modules/core/search/SearchWidget.vue` and loaded through the static registry and `WidgetHost`. Search-provider changes still update the existing `user_settings.search_provider` preference.

### Step 4 — First data-bearing section (implemented)

Weather is extracted into `src/modules/core/weather/WeatherWidget.vue`. The existing HomePage remains responsible for Open-Meteo requests, request sequencing and city preference persistence; the widget owns presentation and emits refresh/search/input actions.

### Step 5 — Generic dashboard rendering (implemented)

All five existing Home dashboard sections are represented by registered components:

- `core.hero.main` → `HeroWidget.vue`
- `core.weather.main` → `WeatherWidget.vue`
- `core.search.main` → `SearchWidget.vue`
- `workspace.bookmarks.preview` → `BookmarksWidget.vue`
- `workspace.focus.preview` → `WorkspaceWidget.vue`

The registry maps each definition to its existing persisted layout ID through `layoutKey`. `HomePage.vue` now uses one generic `WidgetHost` renderer. Existing saved layout records are not rewritten. Manual desktop/mobile visual regression is still required before merge.

### Step 6 — Layout compatibility (Workspace templates)

This step is the **Workspace layout-template work** and is **separate from** the Home Widget Runtime migration above. It does not require migrating the WorkspacePage.vue overview summary cards into `WidgetHost` — that is not a prerequisite here.

Adapt the existing layout profiles to the shared span domain `3 | 4 | 6 | 8 | 12`. Verify all templates, saved order, visibility, density and span values before adding new widget types. Verify span `3` is not mapped to span `4`, and that unknown widget IDs are preserved. Apply the read/write rules in §8 (migration to `balanced`, code-owned defaults for other templates, Analytics hidden by default, merge-based writes).

### Step 7 — Priority practical integration: VPS Monitor (planned)

VPS Monitor is the prioritized personal-infrastructure integration for the Workspace / Personal Center overview. It should begin only after the Widget Runtime contracts/status semantics and Workspace layout compatibility/persistence foundations required by this plan are verified. It is a Workspace feature integration, not a reason to migrate all existing Workspace summary cards into WidgetHost: those cards currently render directly in WorkspacePage.vue and must retain that path unless a separate architectural need is proven.

Before implementation, follow docs/product/vps-monitor-blueprint.md Phase 0 and Phase 1. Confirm VPS topology, provider quota/reset rules, trustworthy per-node checks, the actual client-side measurement path, and whether a safe outbound-only collector can supply the required metrics. Do not infer provider-billed remaining traffic from local counters, and do not label a server-side probe as the owner's device-to-node latency.

Implement in bounded phases: data-source proof; lightweight outbound-only collection and authenticated ingestion/read APIs; the direct-rendered Workspace card; then optional history/alerts. Keep VPS-specific collection and business logic outside the generic WidgetHost. Keep credentials server-side, use Preview-first validation, and do not change the VPS firewall, DNS, proxy configuration, Production, database or RLS without explicit authorization.

The existing Cloudflare Workers Analytics card remains a separate traffic/runtime analytics integration and must not be treated as VPS provider billing or quota data. Other integrations (for example GitHub workflow status) remain later candidates rather than prerequisites for VPS Monitor.

### Tests and acceptance (required before merge)

Add, run, and record results (PASSED / FAILED / UNVERIFIED) for:

**Home Widget Runtime**
1. Contract, registry types and normalization; status semantics (Step 1).
2. `WidgetHost` sibling isolation (Step 2).

**Workspace layout templates + persistence (§8 rules)**
3. v1 -> v2 migration preserves the entire original layout.
4. Workspace span `3` is not converted to span `4`.
5. Unknown widget IDs are preserved through read/migrate.
6. v2 profile round-trip (write then read back).
7. The active v2 template generates the correct v1 projection.
8. Legacy write to only `workspaceDashboard` never loses `workspaceDashboardProfiles`.
9. New client on restart recognizes a legacy modification to the v1 projection.
10. Switching templates does not corrupt non-selected templates.
11. Home, `favorites` and other root `layout` namespaces are not overwritten.
12. Analytics stays hidden by default; a previously enabled user Analytics setting is not lost.
13. Downgrade + re-upgrade: reconcile a legacy projection change deterministically into the active template; report conflict and never silently overwrite; a legacy write must never delete `workspaceDashboardProfiles`.

## 13. Rollback and release safety

- Keep Home Widget Runtime migration and Workspace layout-template work as **separate, sequenced work streams**. Workspace layout-template work (Steps 1–6) is **not** gated on migrating WorkspacePage.vue overview summary cards into `WidgetHost` (Step 2).
- Work on a feature branch; do not commit the foundation directly to `main`.
- Keep the old dashboard render path available until the new host passes acceptance.
- Do not rename/remove existing widget IDs in the first migration.
- Do not change the current Supabase schema during the first runtime proof.
- If the registry or host fails, revert the dashboard adapter and restore the old conditional renderer.
- Merge only after the required tests (§12) pass, CI and manual desktop/mobile checks pass, account-isolation regression tests pass, and legacy-client compatibility is accepted.
