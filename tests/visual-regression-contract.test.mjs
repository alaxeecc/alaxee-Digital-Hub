import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { VISUAL_PRESETS, MOTION_LEVELS } from '../src/lib/visual-preferences.mjs'

const css = readFileSync(new URL('../src/styles/main.css', import.meta.url), 'utf8')
const app = readFileSync(new URL('../src/App.vue', import.meta.url), 'utf8')
const theme = readFileSync(new URL('../src/lib/theme.ts', import.meta.url), 'utf8')
const widgetHost = readFileSync(new URL('../src/components/widgets/WidgetHost.vue', import.meta.url), 'utf8')
const weather = readFileSync(new URL('../src/modules/core/weather/WeatherWidget.vue', import.meta.url), 'utf8')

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


test('Hero and Weather stay paired through the WidgetHost wrapper with stable compact height', () => {
  assert.ok(css.includes('.home-widget.widget-hero .widget-host > .hero-card'))
  assert.ok(css.includes('.home-widget.widget-weather .widget-host > .weather-card'))
  assert.ok(css.includes('align-self: stretch'))
  assert.ok(css.includes('min-height: 142px'))
  const hero = readFileSync(new URL('../src/modules/core/hero/HeroWidget.vue', import.meta.url), 'utf8')
  const weather = readFileSync(new URL('../src/modules/core/weather/WeatherWidget.vue', import.meta.url), 'utf8')
  assert.ok(hero.includes('class="hero-time-block"'))
  assert.ok(!hero.includes('class="hero-aside"'))
  assert.ok(weather.includes('<details class="weather-details">'))
  assert.ok(weather.includes('<summary>详细天气 · 未来 5 日</summary>'))
  assert.ok(css.includes('grid-template-columns: repeat(auto-fill, minmax(min(100%, 165px), 1fr))'))
})


test('dashboard cards never inherit equal grid-row heights or fixed blank minimum heights', () => {
  assert.match(css, /\.home-layout-grid > \.home-widget \{[\s\S]*?height: auto !important/)
  assert.match(css, /\.home-layout-grid > \.home-widget > \.widget-host \{[\s\S]*?flex: none !important/)
  assert.match(css, /\.home-widget\.widget-hero \.hero-card \{[\s\S]*?min-height: 0 !important/)
  assert.match(css, /\.home-widget\.widget-weather \.weather-card \{[\s\S]*?min-height: 0 !important/)
  assert.match(weather, /weather-placeholder/)
})
