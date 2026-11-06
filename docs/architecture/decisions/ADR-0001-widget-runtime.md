# ADR-0001: First-party Widget Runtime

- Status: Accepted for v0.4 design; implementation pending.
- Date: 2026-10-31
- Context: ALAXEE already has a customizable Home dashboard, a separate private Workspace, a global Command Palette and Quick Action modal. Future integrations need a stable extension point without turning the core page into a large collection of feature-specific branches.

## Decision

1. Build a first-party, code-owned module registry.
2. Treat modules and widgets as different concepts. A module may expose multiple optional capabilities; a widget is only one visual surface.
3. Load built-in widget components with local Vue async imports.
4. Evolve the current Home dashboard first. Do not move the existing Workspace management page into the widget runtime.
5. Preserve the existing layout profiles and preference data through adapters.
6. Keep existing business services and Supabase RLS as the source of truth.
7. Defer third-party code, remote bundles, iframe sandbox execution, low-code editors and marketplace distribution.
8. Add no database table until a real relational/query/security requirement is demonstrated.

## Alternatives considered

### Convert every existing feature into a widget immediately

Rejected. It creates migration risk, conflates page-level workflows with dashboard projections, and does not improve business boundaries by itself.

### Store component URLs or user-authored JavaScript in the database

Rejected. A database record must not become an executable-code distribution channel. This would require a mature sandbox, signing, permission prompts, review pipeline and supply-chain controls.

### Use iframe for every widget

Rejected for the first-party runtime. Iframes add cross-context messaging, focus, sizing, accessibility, theme propagation and deployment complexity without providing meaningful isolation for code that is already shipped in the same application. Revisit only for untrusted third-party widgets on a separate origin with a strict protocol.

### Replace the existing grid/layout system before proving a gap

Rejected. Existing profile, span and ordering behavior is already implemented. Keep it and evaluate a Vue 3 grid dependency only when freeform placement/resize requirements justify it.

### Create several widget registry tables now

Rejected. Built-in component definitions are static code. User-specific instances can initially use a versioned settings namespace. Relational tables become appropriate only when catalog distribution, independent querying, sharing or scale requires them.

## Consequences

Positive:

- A new first-party dashboard widget can be registered without another large HomePage conditional branch.
- The dashboard host owns common lifecycle, error and status behavior.
- Existing business modules remain independently maintainable.
- Third-party extension security is not prematurely introduced.

Trade-offs:

- The initial registry is not dynamically extensible by end users.
- Some business modules may temporarily have both a page UI and a widget projection.
- The settings JSONB namespace needs careful merge and migration tests.
- True freeform grid resizing may require a later library evaluation.

## Revisit when

- There are at least several stable first-party widgets with repeated configuration needs.
- A concrete widget requires x/y placement and true resize behavior.
- Third-party widget distribution has a real product/security design.
- User settings JSONB becomes operationally unsuitable for widget instances.
