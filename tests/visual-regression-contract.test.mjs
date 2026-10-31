import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { VISUAL_PRESETS, MOTION_LEVELS } from '../src/lib/visual-preferences.mjs'

const css = readFileSync(new URL('../src/styles/main.css', import.meta.url), 'utf8')
const app = readFileSync(new URL('../src/App.vue', import.meta.url), 'utf8')
const theme = readFileSync(new URL('../src/lib/theme.ts', import.meta.url), 'utf8')
const widgetHost = readFileSync(new URL('../src/components/widgets/WidgetHost.vue', import.meta.url), 'utf8')

test('all four saved visual presets retain a dedicated ambient background layer', () => {
  assert.equal(VISUAL_PRESETS.length, 4)
  for (const preset of VISUAL_PRESETS) {
    assert.ok(css.includes(":root[data-visual-preset='" + preset.id + "']"))
    assert.ok(css.includes(":root[data-visual-preset='" + preset.id + "'] .ambient-backdrop::after"))
  }
})

test('light theme and shared glass surface tokens remain available', () => {
  assert.ok(css.includes(":root[data-theme='light']"))
  assert.ok(css.includes('--surface:'))
  assert.ok(css.includes('--border:'))
  assert.ok(css.includes('.glass-panel'))
})

test('wallpaper preferences are applied through shared root variables', () => {
  assert.ok(theme.includes('--wallpaper-image'))
  assert.ok(theme.includes('--wallpaper-overlay'))
  assert.ok(theme.includes('--wallpaper-blur'))
  assert.ok(css.includes('var(--wallpaper-image)'))
})

test('full, subtle and off motion settings plus OS reduced-motion remain supported', () => {
  assert.deepEqual([...MOTION_LEVELS], ['full', 'subtle', 'off'])
  assert.ok(css.includes("data-motion='subtle'"))
  assert.ok(css.includes("data-motion='off'"))
  assert.ok(css.includes('prefers-reduced-motion: reduce'))
})

test('the ambient background stays at app shell level, not inside individual widgets', () => {
  const backgroundIndex = app.indexOf('<div class="ambient-backdrop" aria-hidden="true"></div>')
  const shellIndex = app.indexOf('<div class="app-shell">')
  assert.ok(backgroundIndex >= 0 && shellIndex > backgroundIndex)
  assert.ok(!widgetHost.includes('ambient-backdrop'))
})


test('shortcut spotlight is event-driven, mouse-only, touch-safe and keyboard-visible', () => {
  const bookmarks = readFileSync(new URL('../src/modules/workspace/bookmarks/BookmarksWidget.vue', import.meta.url), 'utf8')
  assert.ok(bookmarks.includes('@pointermove="updateCardSpotlight"'))
  assert.ok(bookmarks.includes('@pointerleave="resetCardSpotlight"'))
  assert.ok(bookmarks.includes("event.pointerType !== 'mouse'"))
  assert.ok(css.includes('@media (hover: hover) and (pointer: fine)'))
  assert.ok(css.includes('.shortcut-card:focus-visible'))
  assert.ok(css.includes('.shortcut-card::after'))
})


test('dashboard cards use content height and shortcut grids adapt to available width', () => {
  const lastGridRule = css.lastIndexOf('.home-layout-grid {')
  const gridRule = css.slice(lastGridRule, css.indexOf('}', lastGridRule))
  assert.ok(gridRule.includes('align-items: start'))
  assert.ok(css.includes('.home-widget {\n  align-self: start'))
  assert.ok(css.includes('.hero-card {\n  height: auto'))
  assert.ok(css.includes('.widget-weather .weather-card {\n  height: auto'))
  assert.ok(css.includes('grid-template-columns: repeat(auto-fill, minmax(min(100%, 165px), 1fr))'))
})
