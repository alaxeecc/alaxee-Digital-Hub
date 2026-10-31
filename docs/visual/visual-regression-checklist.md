# ALAXEE Visual Regression Checklist

> Status: automated source-contract coverage is added; actual browser visual approval is pending.

## Browser comparison matrix

Capture screenshots from the same preview commit and viewport for each comparison. Compare against the current v0.3.0 visual baseline, not against an imagined redesign.

### Theme and ambient background
- [ ] Dark theme + Aurora
- [ ] Dark theme + Solstice
- [ ] Dark theme + Prism
- [ ] Dark theme + Nocturne
- [ ] Light theme + all four presets
- [ ] No custom wallpaper
- [ ] Custom wallpaper with low / medium / high overlay
- [ ] Wallpaper blur at 0px and a non-zero value

### Motion and accessibility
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
- [ ] Loading/error fallback does not cover or shift unrelated widgets

## Acceptance rules

1. Preserve the existing four visual identities, glass surfaces, typography, wallpaper settings and background composition.
2. WidgetHost loading/error states must inherit the same theme tokens and must not introduce a competing page background.
3. No horizontal overflow at 320px.
4. The off and OS reduced-motion settings must not leave continuously animated UI elements running.
5. A production build or static CSS test is not a substitute for checking the live browser preview.

## Automated guard

Run npm test. The visual-contract test checks that preset selectors, theme tokens, wallpaper variables, global background ownership and motion controls remain in the source. It does not generate screenshots or claim pixel-level comparison.


### Layout density and card proportions
- [ ] Hero and Weather have the same outer height in the paired desktop row before weather loads.
- [ ] Hero and Weather retain the same outer height after weather loads.
- [ ] Weather's default state remains compact; five-day forecast is collapsed until requested.
- [ ] Expanding weather details is intentional and does not cause horizontal overflow.
- [ ] Shortcut grid with 4 items
- [ ] Shortcut grid with 8 items
- [ ] Shortcut grid with 12+ items
- [ ] Shortcut cards keep icon and label visually proportional at desktop, tablet and mobile widths.
- [ ] Adding a new registered widget does not require a one-off CSS breakpoint for the existing shortcut count.
