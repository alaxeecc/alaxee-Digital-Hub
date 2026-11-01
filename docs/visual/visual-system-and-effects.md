# ALAXEE Visual System & Effects Research

> Purpose: Preserve the existing visual identity while allowing evidence-based visual improvements.
> Status: Aurora with the shared translucent glass material is the only active visual target. Signal Atlas, Editorial Canvas and other theme directions are paused references; external effects remain a research queue, not approved dependencies.

## 1. Current visual baseline

The current application has a functional shared visual system. The default Aurora preset and shared glass surface contract form the single design target for this phase. The other five preset IDs remain supported for saved-preference compatibility, but they are not active design targets.

### Existing implementation

- Shared theme tokens and glass surfaces are defined in `src/styles/main.css`.
- The App shell owns the global `.ambient-backdrop` layers.
- The four legacy preset IDs remain supported alongside the `observatory` (Signal Atlas) and `atelier` (Editorial Canvas) prototypes.
- User wallpaper support includes an overlay-strength value and blur value.
- Visual preferences are normalized in `src/lib/visual-preferences.mjs`.
- Theme and visual preferences are applied in `src/lib/theme.ts` and `src/App.vue`.
- Motion levels are `full`, `subtle` and `off`; the CSS also honors `prefers-reduced-motion`.
- Existing modules use shared surfaces and controls such as `.glass-panel`, `--surface`, `--border`, `--text`, `--muted`, `--accent` and `--shadow`.

### Saved visual preset compatibility

All six persisted preset IDs remain supported. Aurora is the default and the only first-tier visual direction in the current phase. The other five presets remain accessible in a collapsed “other saved themes” section so existing account preferences continue to work; they are not active redesign targets.

### Paused composition experiments

Signal Atlas (`observatory`) and Editorial Canvas (`atelier`) remain in the codebase as reversible historical experiments. They are not approved directions and must not be extended while the project is focused on the Aurora glass baseline.

| Direction | Identity | Composition rule |
|---|---|---|
| Signal Atlas (`observatory`) | Cartographic instrument / signal control surface | Mapped field artwork, asymmetric instrument panels, clear operational hierarchy, cyan/brass accents |
| Editorial Canvas (`atelier`) | Independent publication / personal index | Paper-and-ink planes, editorial typography, ruled shortcut index and restrained vermilion markers |

The two prototypes use the same application content, user layout configuration and widget components. Their difference lives in the visual composition and component surfaces, not in duplicated product logic.

## 2. Visual architecture rules

1. **The App shell owns the page background.** Widgets do not create competing full-screen backgrounds or independent wallpaper layers.
2. **Shared tokens are the single source of truth.** Widgets inherit theme colors, surfaces, borders, shadows and accent colors from the root.
3. **Glass is a system, not an effect to repeat everywhere.** Do not wrap an existing glass panel inside another glass panel.
4. **One dominant background effect at a time.** Multiple heavy particle/WebGL effects must not compete for the same visual layer.
5. **Prefer CSS for simple motion.** Use GSAP or WebGL only when the actual visual result justifies the runtime and maintenance cost.
6. **Progressive enhancement.** Every advanced effect needs a static or CSS fallback; the app must remain usable without WebGL, blur or animation.
7. **Motion preferences are mandatory.** All new effects must implement `full`, `subtle` and `off`, and respect the operating system's reduced-motion preference.
8. **Mobile and battery constraints matter.** Heavy effects should be lazy-loaded, throttled or disabled on constrained devices where appropriate.
9. **No remote code execution.** Do not load unreviewed effect scripts or widget bundles from arbitrary CDNs at runtime.
10. **Visual details must not hide function.** Maintain text contrast, focus visibility, keyboard operation and readable content above effects.

## 3. Effect research queue

The following are references collected for investigation. Their presence here does not mean their code is approved, their license has been verified, or their dependencies should be installed.

### Curated discovery and interaction references

- [yazelin/web-effects-collector](https://github.com/yazelin/web-effects-collector) — curated starting point for discovering real web effects.
- Holly Nova — previously collected visual reference for card, button and link interactions. Re-check the original reference URL and implementation before selecting a specific effect.

### Specific effect implementations to inspect

- [PavelDoGreat/WebGL-Fluid-Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation) — fluid simulation / pointer interaction.
- [brunosimon/folio-2019](https://github.com/brunosimon/folio-2019) — immersive 3D portfolio and scene composition.
- [greensock/gsap](https://github.com/greensock/gsap) — animation orchestration library; evaluate only for effects whose complexity warrants it.
- [DGFX/codrops-dreamy-particles](https://github.com/DGFX/codrops-dreamy-particles) — particle-based visual treatment.

## 4. Mandatory review checklist for each candidate effect

Before integrating any effect, record:

- Original repository and author.
- Exact source files and implementation mechanism.
- Working demo and the behavior actually observed.
- License and any asset/font restrictions.
- Runtime dependencies and bundle-size impact.
- GPU/CPU cost, memory use and behavior on low-power devices.
- Mobile/touch interaction and responsive fallback.
- Compatibility with ALAXEE's themes, wallpaper overlay and glass surfaces.
- Compatibility with `full`, `subtle`, `off` and `prefers-reduced-motion`.
- Accessibility: contrast, keyboard focus, reduced-motion, non-color status.
- Cleanup behavior: listeners, RAF loops, observers, contexts and GPU resources.
- Long-term maintenance risk and whether the effect can be implemented more simply with existing CSS.

Do not copy an effect based only on a screenshot or promotional demo. Inspect the original implementation and confirm that its license permits the intended use.

## 5. Recommended visual workstreams

### Background and ambient effects

- Maintain one global background controller in the App shell.
- Keep preset selection, wallpaper, overlay, blur and motion settings compatible.
- Keep artwork and motion from paused theme experiments out of the active Aurora baseline; retain their implementations only for existing saved preferences and reference.
- Keep fluid/particle/WebGL work outside the default runtime unless a separate, measured experiment proves its value and safety.
- Avoid continuous pointer-following GPU effects on mobile by default.

### Cards, buttons and links

- Prioritize subtle, shared interaction primitives: hover elevation, border glow, focus treatment, press feedback and short transitions.
- Use the same interaction tokens across built-in widgets.
- Avoid adding a different animation library or interaction style to each widget.

### Widget visual integration

- WidgetHost owns loading/error presentation and follows the same glass/typography tokens.
- Widgets own their internal content layout, not global theme or background behavior.
- New widget components should reuse current classes whenever the visual role is equivalent.

## 6. Visual acceptance matrix

Every significant visual change should be checked in:

| Dimension | Required cases |
|---|---|
| Theme | Dark and light |
| Preset | Aurora glass baseline as the active target; the other five IDs remain compatibility-only |
| Background | No wallpaper and custom wallpaper |
| Wallpaper treatment | Overlay and blur variations |
| Motion | Full, subtle, off |
| Accessibility | OS reduced-motion enabled |
| Viewport | Desktop, tablet, narrow mobile |
| Performance | Integrated GPU / low-power device where available |
| Content | Long titles, empty states, loading, errors and keyboard focus |

A change is not visually complete merely because the production build passes. It must be checked in the actual browser preview.


## 7. Automated visual regression guard

The repository includes a static visual-contract test in tests/visual-regression-contract.test.mjs. It protects the presence of the four preset background layers, light-theme tokens, wallpaper variables, shared glass surface and reduced-motion switches.

This is a regression guard for source-level contracts, **not** a screenshot comparison and not proof that every layout looks correct in a browser. The actual preview still requires the browser matrix in [visual-regression-checklist.md](./visual-regression-checklist.md) before this PR can be considered visually approved.


## 8. Audited candidate register

See [Effect research](./effect-research.md) for source-level findings, license caveats, dependency/quality risks and the decision record. A first native CSS/pointer spotlight has been added to shortcut cards; no effect library or WebGL dependency has been added.


## 9. Content density and paired-card rules

The Hero and Weather widgets occupy one paired top row in the standard layout. Their wrapper hierarchy is `.home-widget → .widget-host → widget root`; all height/alignment rules must target the actual widget root inside WidgetHost. Legacy direct-child selectors are invalid after the WidgetHost migration and must not be reintroduced.

The pair uses one shared 112px minimum height on desktop (108px on narrow mobile) and fills the same grid row. The visible Hero surface is capped at 500px and Weather at 320px; the wrappers keep their configured grid spans but align the two surfaces edge-to-edge around the centre of the content canvas. Weather's default state is deliberately concise: current conditions, city/update time and a compact disclosure. Five-day forecast, detailed metrics and city editing are inside the collapsed native `details` panel once weather is available. This keeps the row stable before and after the weather request resolves. Expanding details is an intentional user action and may increase the row height.

The Hero uses a two-sided composition: greeting/identity on one side and time/date on the other. The previous decorative side panel was removed because it occupied space without adding useful content.

The canonical responsive page/card layout now lives in `src/styles/layout-system.css`, imported immediately after `main.css`. It caps the shared page frame at 1240px; applies deliberate content measures to Home search (920px), shortcuts (1120px) and workspace preview (860px); keeps other Home widgets at intrinsic height; and defines compact responsive grids for Workspace and Settings. Workspace's bookmark collection occupies a full row, Todo and Notes share two equal columns, and the small account action card is centered. Settings uses two columns and the low-density backup panel no longer takes a full row. Earlier experimental v0.4 layout overrides were removed from `main.css`.

Future widgets should declare sensible spans and compact content defaults. Avoid row-wide equal heights for unrelated modules. Check the entire page composition at desktop, tablet and mobile widths; reducing card whitespace should not leave isolated, disconnected components.

The new CSS system is a structural first pass, not screenshot approval. Final typography, spacing and proportions still need real-browser review across the matrix in [visual-regression-checklist.md](./visual-regression-checklist.md).


## Shared glass material contract — 2026-11

All visual presets now share one material layer: `src/styles/visual-materials.css`. It is imported after `main.css` and `layout-system.css`, so legacy theme selectors cannot silently replace a card's material.

**Themes may change:** ambient background, SVG/artwork, color atmosphere, accent tint and typography.

**Themes may not independently change:** card opacity, backdrop blur, border treatment, material shadow or surface radius. Those are controlled by shared `--alaxee-glass-*` tokens, with dark/light variants only.

The contract explicitly covers Hero, Weather, Search, shortcut section/cards, Workspace teaser/statistics/bookmark cards, Workspace and Settings panels. Primary surfaces use the stronger blur; nested cards use a lighter 14px blur to limit compositing cost. Component sizing and content spacing remain in the layout system and are not governed by this material file.

When adding a new card component, add its class to the appropriate primary or secondary surface group in `visual-materials.css` and extend `tests/visual-system-ui.test.mjs`. Do not add per-preset background/blur overrides for that component.
