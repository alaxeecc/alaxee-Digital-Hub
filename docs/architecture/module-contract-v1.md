# ALAXEE Module Contract v1

> Status: Proposed contract for first-party modules.  
> Compatibility target: Vue 3 + TypeScript + Vite SPA.  
> Security model: trusted code bundled at build time; user-specific configuration is data, never executable code.

## 1. Concepts

### Module

A module is a product capability with a stable identity. It may provide one or more capabilities:

- a route or full-page experience;
- commands for the global Command Palette;
- a search provider;
- one or more dashboard widgets;
- status reports;
- event type declarations.

A module does not have to provide a widget. Existing bookmark, todo and note management can remain full-page/business modules while optionally exposing small dashboard widgets later.

### Widget

A widget is a visual projection of a module's capability. It is hosted by the dashboard runtime and may be added, removed, ordered, hidden or configured by the user.

A widget is not an independent security boundary. It runs inside the ALAXEE application with the permissions granted to the application. Therefore, widget code must be first-party and trusted in v1.

### Instance

A widget instance is a user's placement/configuration of a registered widget. It refers to a code-defined widget by stable ID. The instance contains JSON configuration and layout data; it never contains JavaScript source or an arbitrary component URL.

## 2. Identity and versioning

- `moduleId`: stable reverse-DNS-like ID, such as `core.search` or `integrations.cloudflare-usage`.
- `widgetId`: stable ID within a module, such as `core.search.main`.
- `version`: implementation release version (SemVer recommended).
- `apiVersion`: contract version. Initial value: `1`.
- `configVersion`: version of a widget's persisted configuration schema.

Changing a title, icon or description does not require an API version change. Removing/renaming a required context field, changing status semantics, or changing lifecycle behavior incompatibly requires a new API version.

The runtime must reject an unsupported `apiVersion` with an actionable compatibility message. It must not attempt to load a widget with an unknown contract.

## 3. Contract types (design reference)

The following is the proposed TypeScript shape. Exact imports and names can be refined during the implementation PR.

```ts
import type { Component } from 'vue'

export type ModuleId = string
export type WidgetId = string
export type ApiVersion = 1

export type WidgetSpan = 4 | 6 | 8 | 12

export type RuntimeState =
  | 'loading'
  | 'ready'
  | 'stale'
  | 'error'
  | 'disabled'

export type ServiceState =
  | 'ok'
  | 'degraded'
  | 'down'
  | 'unknown'

export interface WidgetHealthReport {
  sourceId: string
  state: ServiceState
  checkedAt: string
  staleAfterSeconds: number
  summary?: string
  detailsUrl?: string
}

export interface WidgetSize {
  minSpan?: WidgetSpan
  defaultSpan: WidgetSpan
  maxSpan?: WidgetSpan
}

export interface WidgetConfigDefinition<TConfig = unknown> {
  configVersion: number
  validate(value: unknown): value is TConfig
  defaults: TConfig
}

export interface WidgetContext<TConfig = unknown> {
  widgetInstanceId: string
  moduleId: ModuleId
  widgetId: WidgetId
  config: Readonly<TConfig>
  updateConfig(next: TConfig): Promise<void>
  reportHealth(report: WidgetHealthReport): void
  clearHealth(sourceId?: string): void
}

export interface WidgetDefinition<TConfig = unknown> {
  id: WidgetId
  layoutKey: string // compatibility mapping for existing dashboard layout IDs
  title: string
  description?: string
  apiVersion: ApiVersion
  size: WidgetSize
  config: WidgetConfigDefinition<TConfig>
  load: () => Promise<{ default: Component }>
}

export interface SearchResult {
  id: string
  title: string
  subtitle?: string
  kind: string
  route?: string
  actionId?: string
}

export interface SearchProvider {
  id: string
  search(query: string, signal: AbortSignal): Promise<SearchResult[]>
}

export interface ModuleDefinition {
  id: ModuleId
  version: string
  apiVersion: ApiVersion
  title: string
  description?: string
  widgets?: readonly WidgetDefinition[]
  searchProviders?: readonly SearchProvider[]
  // Routes, commands, events and status providers are optional capabilities
  // and will be added only where a real module requires them.
}
```

## 4. Widget lifecycle

The host owns the lifecycle. Widgets must not register global listeners or timers without cleaning them up.

1. **Resolve** — find the widget definition in the static registry and validate `apiVersion`.
2. **Prepare** — validate persisted configuration against `configVersion`; apply defaults when absent.
3. **Load** — lazy-load the local Vue component.
4. **Mount** — provide a narrow `WidgetContext`.
5. **Refresh** — the widget or its feature service requests/refreshes data according to a bounded policy. A single global high-frequency polling loop is not allowed.
6. **Report** — report runtime state separately from service health.
7. **Suspend** — stop optional timers/polling when the widget is hidden, inactive or outside an agreed visibility policy.
8. **Unmount** — cancel requests, timers and listeners; clear stale health when appropriate.

The first runtime may implement only the minimum lifecycle required by the initial widgets. The contract reserves later lifecycle hooks without requiring speculative infrastructure now.

## 5. Status semantics

Two different state dimensions must never be collapsed:

### Runtime state

Describes the widget collector/UI itself:

- `loading`: component/data is initializing.
- `ready`: widget successfully rendered and latest required read succeeded.
- `stale`: last result exists but exceeded its freshness limit.
- `error`: widget code or required data collection failed.
- `disabled`: user or runtime disabled the widget.

### Service state

Describes the external object being observed:

- `ok`: last check confirms expected operation.
- `degraded`: service responds but a defined threshold is breached.
- `down`: a reliable check confirms the service is unavailable.
- `unknown`: no valid current conclusion can be made.

A 401 from the Cloudflare API means the collector credentials/authorization need attention; it does **not** prove Cloudflare itself is down. A network timeout means `unknown` unless the check model supports a stronger conclusion.

Every report includes `checkedAt` and `staleAfterSeconds`. If it expires, the aggregator must not continue showing a healthy green state.

## 6. Configuration and layout contract

A user instance contains data only:

```ts
export interface WidgetInstanceV1 {
  instanceId: string
  moduleId: ModuleId
  widgetId: WidgetId
  apiVersion: ApiVersion
  configVersion: number
  enabled: boolean
  order: number
  span: WidgetSpan
  config: Record<string, unknown>
}
```

Rules:

- IDs are stable and unique per instance.
- The runtime resolves the component through the local registry, never from a URL in user data.
- Unknown widgets are preserved as disabled/unsupported records during reads; do not silently delete their configuration.
- Invalid configuration is replaced with safe defaults only after preserving the original value for diagnostic/recovery purposes.
- Layout migration must preserve existing template selection, visibility, order and span.

The current dashboard uses spans 4/6/8/12 and three saved profiles. V1 must adapt that model instead of forcing an immediate x/y grid rewrite.

## 7. Permissions and data access

The module manifest may declare capability requirements, but declarations are not a security grant.

- All database queries continue to rely on authenticated Supabase sessions and RLS.
- A widget receives only the APIs/configuration it needs.
- Do not expose Supabase service-role keys, Cloudflare API tokens, GitHub tokens or other secrets to browser code.
- External authenticated calls must pass through a server-side proxy/Worker with user authentication, input validation and least-privilege credentials.
- User-configurable network targets require SSRF defenses (scheme/host/IP validation, private/reserved address denial, redirect validation, timeout and response-size bounds). Do not ship a generic proxy in v1.
- Third-party code, remote bundles and iframe widgets are outside this contract version.

## 8. Search, commands, events and routes

The existing Command Palette remains the user-facing entry point. In v1, existing search logic is not rewritten. The contract only establishes optional provider adapters so modules can add results incrementally.

Search providers must:

- accept an abort signal;
- have a bounded timeout and result count;
- return normalized results, not raw database rows;
- avoid returning private data to unauthenticated sessions;
- fail independently so one slow provider cannot block all results.

Events and commands should be declared as typed capabilities when implemented. Do not create a generic event bus or notification engine before at least two real modules need to exchange events.

## 9. Visual continuity and effects

The runtime must preserve the existing ALAXEE visual system rather than introducing a generic admin-dashboard skin.

Current visual foundations that must remain authoritative:

- `src/styles/main.css`: shared glass surfaces, borders, shadows, spacing and interaction styles.
- `src/lib/visual-preferences.mjs` and `src/lib/theme.ts`: visual preset, theme, wallpaper, overlay, blur and motion preference behavior.
- Root attributes such as `data-theme`, `data-visual-preset`, `data-wallpaper` and `data-motion`.

Rules for new widgets:

- Use existing semantic CSS variables (for example `--surface`, `--surface-strong`, `--border`, `--text`, `--muted`, `--faint`, `--accent` and `--shadow`) instead of hard-coded theme colors.
- Reuse established classes/primitives such as `glass-panel` where appropriate. Avoid nesting extra glass cards around a widget that already renders its own panel.
- Widgets do not own the page background, wallpaper, global glow layers or visual preset selection.
- Motion must honor the existing `data-motion` modes (`full`, `subtle`, `off`) and `prefers-reduced-motion`. Do not add always-on high-frequency animation by default.
- New decorative effects must be selected from inspected, licensed, compatible implementations with documented performance cost. Prefer progressive enhancement and static fallbacks.
- A widget must remain usable when blur, animation, WebGL or other optional effects are unavailable.

The shared design system is a product constraint and part of the module contract, not optional decoration.

## 10. Styling and accessibility

- Widgets consume shared design tokens and existing UI primitives.
- Do not bundle a separate CSS framework per widget.
- Widget styles must be scoped or use namespaced classes.
- The host provides common title, actions, loading, error and empty states.
- Widgets must support keyboard focus, accessible names and reduced-motion preferences.
- A widget cannot change document-level theme variables or global page layout outside its host.

## 11. Compatibility policy

- V1 runtime supports `apiVersion: 1`.
- V1 widget configurations declare their own `configVersion`.
- A breaking contract change requires an explicit migration function and tests.
- Removing a widget from the registry must not silently erase user layout/configuration.
- Feature modules can be upgraded independently only while retaining contract compatibility.
