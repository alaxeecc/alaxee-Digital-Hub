# ALAXEE visual effect research — v0.4

> Status: source-level screening complete for the first candidate group. No WebGL, animation framework or third-party effect dependency is approved by this document. The first implementation is a small native CSS/pointer spotlight on shortcut cards.

## Product constraints

ALAXEE is a personal workbench that may remain open for hours. Visual quality must not come at the cost of a permanently busy GPU, poor battery life, excessive fans, mobile jank or inaccessible interaction.

The existing visual system remains authoritative:
- Aurora, Solstice, Prism and Nocturne stay as the four ambient visual identities.
- The shared glass panels, theme variables, user wallpaper, wallpaper overlay/blur and full/subtle/off motion preferences stay intact.
- Effects are progressive enhancements; widgets must remain readable and usable without them.
- No effect may rely on remote executable code, user-supplied scripts or a permanently running render loop by default.

## Discovery sources versus implementation sources

| Source | What it is useful for | Decision |
|---|---|---|
| [Web Effects Collector](https://github.com/yazelin/web-effects-collector) | Discovery index of 129 effects across 13 categories, with links to original code and demos | Use for discovery only. Its README explicitly says the original project's copyright/license still belongs to each original author. Verify every original repository separately. |
| [HollyNova Web Motion Showcase](https://github.com/holynova/web-motion-showcase) | 60 small native-JS motion examples and interactive sandboxes | Use as a pattern reference. README says ISC, while package.json metadata says MIT and no standalone LICENSE file was found. Do not vendor its source until the license discrepancy is clarified. |
| [Codrops Dreamy Particles](https://github.com/DGFX/codrops-dreamy-particles) | GPGPU particle research and shader technique | Inspiration only. Repository package metadata has no declared license and the example references separately hosted 3D assets; neither code nor model assets are approved for copying. |
| [Bruno Simon Folio 2019](https://github.com/brunosimon/folio-2019) | 3D scene composition, camera movement and layered storytelling | MIT source license, but a portfolio-scale app with Three.js, Cannon, GSAP, Howler and dat.gui. Do not port the whole application into the dashboard. |
| [PavelDoGreat WebGL Fluid Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation) | Original GPU fluid simulation implementation | MIT. Strong visual reference, but the original script starts a continuous RAF loop, defaults to high dye resolution with bloom/sunrays and has no app-level unmount lifecycle or document-visibility pause. Not approved as a default homepage background. |
| [WebGL Fluid Enhanced](https://github.com/michaelbrusegard/WebGL-Fluid-Enhanced) | Modern TypeScript/package wrapper around the fluid technique | MIT, current package metadata, a documented pause/config API and mobile-oriented options. More promising than copying the original script, but still a GPU simulation requiring explicit lifecycle, visibility, reduced-motion and quality integration before adoption. |
| [Vanta.js](https://github.com/tengbao/vanta) | Configurable Three.js/p5 background demos | MIT package metadata; the project README states roughly 120 KB minified+gzipped (mostly Three.js), and exposes destroy() for cleanup. Too large as a first refinement while the existing CSS ambient system already provides four distinct presets. |
| [Whatamesh](https://github.com/jordienr/whatamesh) | Mesh-gradient color and movement reference | The inspected package metadata did not declare a license and no root LICENSE file was found. Reference only until rights are clear. |
| [GSAP](https://github.com/greensock/GSAP) | Complex timelines and coordinated transitions | The package points to the GSAP Standard License, not an MIT license. Its power is unnecessary for the current small card interactions; reconsider only if the product later needs complex choreographed timelines. See [official license](https://gsap.com/community/standard-license/). |

## First implementation: shortcut-card pointer spotlight

The inspiration comes from the spotlight-card pattern in HollyNova's motion catalogue, simplified for ALAXEE.

What is implemented:
- Pointer coordinates are read from the card's own bounding box and stored as two CSS custom properties.
- A radial CSS gradient is revealed only on devices reporting both hover and a fine pointer.
- Touch/coarse pointers do not receive the effect.
- The decorative layer has pointer-events disabled, so it cannot intercept links.
- Leaving the card clears the pointer coordinates.
- Keyboard focus has a visible accent outline independent of the mouse effect.
- No canvas, WebGL, third-party package, timer or requestAnimationFrame loop is added.
- Existing lift and one-shot glint remain the other interaction layers.

Why this is a safe first step:
- Pointer updates happen only while the mouse moves over a shortcut card.
- The effect uses CSS compositing and a pseudo-element, not per-frame particle simulation.
- Existing motion-off and OS reduced-motion rules keep transitions effectively disabled. This effect does not create an autonomous animation.

## Candidates for later experiments

### Low-risk candidates
1. Hover lift and hover shadow — already partly present in ALAXEE. Improve only if a visual comparison identifies a concrete problem.
2. Spotlight border / local surface glow — current shortcut-card implementation is the first restrained version.
3. Glass glare tilt — could be a per-card optional enhancement, but should use Pointer Events, small rotation limits, touch fallback, reset-on-leave, and no perpetual RAF. Do not apply to every card by default.
4. Focus/press feedback — unify across keyboard and pointer controls without adding new animation dependencies.

### Optional ambient canvas candidates
1. WebGL Fluid Enhanced — test only as an optional background behind the existing ambient layer, never as the default. Require a destroy path, document-visibility pause/resume, a strict quality ceiling, mobile off/low mode, and no rendering when motion is off or OS reduced-motion is requested.
2. Vanta — keep as a comparison reference; cost/extra Three.js dependency is not justified yet.
3. Dreamy Particles — research only until source and asset licensing are clarified; its GPGPU/Three.js/postprocessing stack is not a lightweight homepage feature.
4. tsParticles — potentially easier than custom GPU shaders, but only introduce a small preset after measuring runtime and verifying exact package license/dependency needs.

## Mandatory gates before a background effect can ship

- Inspect the exact source version and its dependency tree; pin versions rather than pulling a floating branch or latest.
- Verify the license of code, textures, model files, fonts and demo media separately.
- Ensure component unmount destroys listeners, RAF loops, observers, GPU programs, textures and contexts.
- Pause when the page is hidden; do not draw when the effect is outside the viewport.
- Respect both ALAXEE's motion setting and OS reduced-motion.
- Use a capped device pixel ratio and low simulation resolution; prefer a static fallback on unsupported WebGL/WebGPU devices.
- Measure CPU/GPU, frame time, memory and battery impact on desktop integrated graphics and mobile.
- Keep the existing wallpaper and all four visual presets composable; do not replace them with a single hard-coded theme.

## Current decision

**Approved:** the native CSS/pointer spotlight refinement on shortcut cards, subject to browser visual comparison.

**Not approved yet:** adding GSAP, Three.js, Vanta, tsParticles, WebGL Fluid Enhanced, Dreamy Particles or Whatamesh to the production dependency graph.

This is deliberately incremental. The next decision should be based on the PR preview at desktop and mobile sizes, then we can decide whether a fluid background prototype is worth a separate, opt-in experiment.
