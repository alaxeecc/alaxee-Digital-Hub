# ALAXEE Visual Regression Checklist

> Status: two contrasting composition prototypes are in active visual review; no design is approved yet.

## Browser comparison matrix

Capture screenshots from the same preview commit and viewport for each comparison. Compare against the current v0.3.0 visual baseline, not against an imagined redesign.

### Theme and ambient background
- [ ] Dark theme + Aurora (legacy preset compatibility)
- [ ] Dark theme + Solstice (legacy preset compatibility)
- [ ] Dark theme + Prism (legacy preset compatibility)
- [ ] Dark theme + Nocturne (legacy preset compatibility)
- [ ] Dark theme + Signal Atlas (instrumented cartographic composition)
- [ ] Dark theme + Editorial Canvas (publication/editorial composition)
- [ ] Light theme + Signal Atlas
- [ ] Light theme + Editorial Canvas
- [ ] No custom wallpaper
- [ ] Custom wallpaper with low / medium / high overlay
- [ ] Wallpaper blur at 0px and a non-zero value

### Motion and accessibility

> The following items remain manual visual/accessibility review tasks. Runtime behavior for the three motion presets and OS reduced-motion override is now covered by Chromium assertions below.

- [ ] Motion = full
- [ ] Motion = subtle
- [ ] Motion = off
- [ ] OS prefers-reduced-motion enabled
- [ ] Keyboard focus is visible on navigation, editor controls and widget actions
- [ ] Text and controls remain readable above wallpaper and ambient layers

### Viewports and content states
- [ ] Desktop (1440px)
- [ ] Tablet (1024px)
- [ ] Mobile (390px)
- [ ] Narrow mobile (320px)
- [ ] Guest homepage
- [ ] Logged-in homepage with populated bookmarks / todos / notes
- [ ] Empty or loading weather state
- [ ] Layout editor open, template switching, reorder, hide/show and save feedback
- [ ] Workspace overview cards support visibility, order and 3/6/12-column width choices; mobile collapses to two columns
- [ ] Settings category navigation at desktop/tablet/mobile widths; selected panel, keyboard focus, and unsaved form state remain clear
- [ ] Loading/error fallback does not cover or shift unrelated widgets

## Acceptance rules

1. Keep the four legacy preset IDs readable for saved preferences, but focus design acceptance on Signal Atlas and Editorial Canvas. The new directions must differ in composition, surfaces and type—not only palette.
2. WidgetHost loading/error states must inherit the same theme tokens and must not introduce a competing page background.
3. No horizontal overflow at 320px.
4. The off and OS reduced-motion settings must not leave continuously animated UI elements running.
5. A production build or static CSS test is not a substitute for checking the live browser preview.

## Automated guard

Run npm test. The visual-contract test checks that preset selectors, theme tokens, wallpaper variables, global background ownership and motion controls remain in the source. It does not generate screenshots or claim pixel-level comparison.


### Layout density and card proportions
- [x] Hero and Weather fill their saved 8:4 (or configured) desktop grid spans from the left to right edge of the page canvas.
- [ ] Hero and Weather have the same outer height in the paired desktop row before weather loads.
- [ ] Hero and Weather retain the same outer height after weather loads.
- [ ] Weather's default state remains compact; five-day forecast is collapsed until requested.
- [ ] Expanding weather details is intentional and does not cause horizontal overflow.
- [ ] Shortcut grid with 4 items
- [ ] Shortcut grid with 8 items
- [ ] Shortcut grid with 12+ items
- [ ] Shortcut cards keep icon and label visually proportional at desktop, tablet and mobile widths.
- [ ] Adding a new registered widget does not require a one-off CSS breakpoint for the existing shortcut count.


## Virtual QA browser diagnostics

The Chromium Virtual QA workflow now generates browser screenshots and layout measurements. These checks are diagnostic and do not replace visual sign-off or pixel-baseline review.

### Automated coverage currently in place
- [x] Home, Workspace and Settings at 2560px, 1440px, 1024px, 900px, 820px, 768px, 390px and 320px widths.
- [x] No horizontal overflow in the primary page/document containers.
- [x] No internal horizontal overflow in Home, Workspace and Settings cards at 900px, 820px and 768px.
- [x] Home shortcut density with synthetic 4 / 5 / 8 / 12 / 20-item fixtures.
- [x] Workspace bookmark density with synthetic 4 / 5 / 8 / 12 / 20-item desktop fixtures.
- [x] Workspace bookmark density with 5 and 20 items on mobile.
- [x] Long bookmark collections scroll within the list region.
- [x] Settings save action remains content-sized and aligned to the right.
- [x] Settings category navigation switches the focused panel while retaining unsaved form values; desktop rail collapses to a touch-friendly mobile category grid.
- [x] Standard page frame remains 1240px at 1440px; ultra-wide frame expands to 1680px at 2560px.
- [x] Guest authentication guard for private routes.
- [x] Home layout editor and Workspace bookmark editor open/close interactions.
- [x] Workspace overview editor previews visibility, order and width changes in a draft; cancel restores the unchanged live overview.
- [x] Workspace overview visibility and width settings persist after refresh and are restored after the QA run.
- [x] Settings viewport screenshot is separate from the full-page document-flow screenshot to avoid sticky-position capture artifacts.
- [x] Signal Atlas and Editorial Canvas artwork labels avoid overlapping Home context, widget cards, search and shortcut content at 1440px.
- [x] Signal Atlas and Editorial Canvas shortcut rows use available width without leaving unused auto-fill columns.
- [x] Motion preset runtime assertions cover full / subtle / off animation behavior and the expected CSS animation timing.
- [x] OS `prefers-reduced-motion: reduce` overrides the selected motion preset and disables continuous animation.

### Still pending before visual sign-off
- [ ] Compare Signal Atlas and Editorial Canvas side by side using identical seeded bookmarks, viewport and theme mode.
- [ ] Review the new 1680px wide-screen composition against the original 1240px screenshots on an actual wide display.
- [ ] Establish reviewed Playwright screenshot baselines in the fixed CI browser environment.
- [ ] Review both prototype directions in dark/light modes, custom wallpaper, overlays and motion modes.
- [ ] Confirm the four legacy presets remain functional for existing saved preferences.
- [ ] Verify keyboard-only focus order and visible focus on every major interaction.
- [ ] Verify successful save + refresh persistence for Home layout, Settings preferences and Workspace actions using isolated QA fixtures.
- [ ] Add a second dedicated test account for automated private-data isolation checks without using a real personal account.
- [ ] Extend browser coverage to Firefox/WebKit after Chromium baselines are stable.

### Interpretation rule

A green Virtual QA run means the automated browser assertions passed for the current fixture and viewport matrix. It does not mean every theme, wallpaper, content combination or visual design choice has been approved. The owner reviews screenshot differences before baselines are added or updated.
