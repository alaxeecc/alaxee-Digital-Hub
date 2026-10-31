# External Design Benchmark — Workspace and Widget Grid

> Research note for the v0.4 → Workspace Widget Grid transition. This is a design comparison, not a request to copy another product.

## Why this review exists

ALAXEE Start already has a recognizable visual direction: dark glass surfaces, soft ambient color, four visual presets, and a personal-start-page hierarchy. The next challenge is not to make every card look more elaborate. It is to make information density, grouping, responsive behavior and editing predictable as the dashboard grows.

The references below were chosen because they solve adjacent problems in real products and publish enough documentation to inspect their interaction model.

## References reviewed

### 1. Homarr — board editing and responsive layouts

Sources:
- https://homarr.dev/docs/getting-started/
- https://homarr.dev/docs/management/boards/
- https://homarr.dev/blog/2026/09/03/homarr-2.0/

Useful ideas:
- Add, move and resize are explicit edit-mode actions rather than permanent drag handles on every card.
- Board layout changes are previewed and validated before save. The 2.0 editor treats moves/resizes transactionally and rolls back invalid collisions.
- Desktop/Base and Mobile can have independent arrangements, with additional breakpoint layouts.
- Containers can group apps, widgets and nested containers, and can collapse without deleting their contents.
- Integration access is separated from widget display and board arrangement.

ALAXEE interpretation:
- Keep a clear **view mode / edit mode** distinction. Avoid always-on resize handles and drag affordances in the normal workspace.
- Treat layout edits as a draft. Validate the result before persisting, and allow cancel/undo.
- Evaluate independent mobile layout only after real usage demonstrates that automatic stacking is insufficient. Supporting multiple manually maintained layouts multiplies save, migration and test cases.
- Preserve a trusted module registry and narrow capabilities. A widget should not receive arbitrary credentials merely because it is placed on a board.

### 2. Glance — information hierarchy and compact columns

Sources:
- https://github.com/glanceapp/glance
- https://github.com/glanceapp/glance/blob/main/docs/configuration.md

Useful ideas:
- Pages are assembled from columns with explicit size roles.
- A split-column can create two or more content lanes and collapses to one column on mobile or when space is insufficient.
- Wide pages are an explicit option rather than an accidental consequence of a fluid container.
- The product emphasizes lightweight rendering and a small number of meaningful visual structures.

ALAXEE interpretation:
- Retain the current bounded content canvas; expand it only at deliberate wide-screen breakpoints.
- Use a small set of predictable layout primitives (full row, two-column, compact side rail) rather than turning every widget into a unique layout rule.
- Keep compact summaries as the default. Expanded detail should be an intentional action, not a card that always consumes maximum height.
- On mobile, collapse composition intelligently rather than shrinking desktop tiles until labels become unreadable.

### 3. Homepage — grouping and density controls

Source:
- https://gethomepage.dev/configs/settings/

Useful ideas:
- Bookmark and service groups can switch between row and column arrangements.
- Column counts are explicit and bounded; larger screens can support more columns without requiring unbounded card growth.
- Groups can be collapsed or start collapsed, and headers can be hidden where they do not add information.
- Full-width behavior is a deliberate option.

ALAXEE interpretation:
- Categories should remain meaningful groups, not just labels attached to every shortcut.
- A future dense mode may offer compact icon-first shortcuts for frequently used services, while preserving the current richer card style as the default.
- Collapsing an infrequently used group may be more useful than globally shrinking every shortcut.

## Proposed ALAXEE design rules

These are the recommendations for the next Workspace Widget Grid prototype; they are not yet an implementation contract.

1. **One visual hierarchy, several density levels.** A module should have one focal element, a clear title/identity and optional secondary details. Compact mode reduces secondary information before it reduces readable text sizes.
2. **Edit mode is temporary.** Enter edit mode, choose Add/Move/Resize/Hide, preview, then Save or Cancel. Controls remain hidden during normal use.
3. **Use semantic spans first.** Existing 4/6/8/12 spans remain compatible. Define stable roles (full, two-thirds, half, one-third) and translate them to CSS Grid at breakpoints.
4. **No silent collision or overflow.** Reject invalid placement, show the preview, and preserve the previous saved layout on failure.
5. **Presets are starting points, not cages.** Keep balanced/minimal/dashboard as useful defaults; allow free editing without forcing every user to build from scratch.
6. **Separate service state from widget health.** A healthy card renderer must not imply the external service is online. Status widgets need explicit freshness and unknown/stale states.
7. **Keep mobile readable.** Start with automatic stacking. Only introduce a separately saved mobile arrangement if browser data and user feedback justify its complexity.
8. **No arbitrary third-party executable widgets in this phase.** External modules remain behind a reviewed server-side integration and permission model.

## Trade-offs to evaluate in the prototype

| Decision | Simpler option | More flexible option | Current recommendation |
|---|---|---|---|
| Responsive layout | One layout with responsive CSS | Separate desktop/mobile coordinates | Start with one semantic layout |
| Widget placement | Fixed span presets | Freeform grid with collision-aware resizing | Keep span presets; prototype resize only after tests |
| Grouping | Flat list of cards | Nested collapsible containers | Start with one-level groups |
| Edit interaction | Always-visible controls | Dedicated edit mode with preview/cancel | Dedicated edit mode |
| Density | Smaller cards and text | Hide/expand secondary details | Preserve readable type; collapse details |
| External modules | Static first-party registry | Community/custom executable widgets | Static first-party registry |

## Review method for alternative AI proposals

When a major visual decision is reached, ask at least two independent AI systems to review the same source material rather than asking for generic “modern dashboard” ideas. Provide:
- current Home / Workspace / Settings screenshots at 1440px, 2560px and 390px;
- the existing dark glass visual language and four presets;
- the existing layout model, responsive CSS, and WidgetHost/module contracts;
- performance, accessibility, security and no-data-loss constraints.

Require each proposal to include:
1. Three materially different layout directions, with pros/cons.
2. Concrete desktop/tablet/mobile wireframes or annotated mockups.
3. Exact grid/span rules and behavior at 320 / 390 / 1024 / 1440 / 2560px.
4. Edit-mode interactions, save/cancel/undo and invalid-layout behavior.
5. How the proposal preserves existing user layouts and visual preferences.
6. Performance/accessibility risks and which open-source references informed it.

Do not accept a generated image as proof of implementation feasibility. Convert the strongest ideas into a measurable browser prototype, then compare it in Playwright against the existing baseline. Do not copy external code or CSS without reviewing its license and maintenance implications.

## Current decision

The current v0.4 work should finish visual and persistence acceptance first. The Workspace Widget Grid prototype should then be built as a separate, reviewable work package. No new grid library or third-party widget runtime is approved by this note.
