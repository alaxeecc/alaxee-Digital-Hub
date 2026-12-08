import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { VISUAL_PRESETS, MOTION_LEVELS } from '../src/lib/visual-preferences.mjs'

const baseCss = readFileSync(new URL('../src/styles/main.css', import.meta.url), 'utf8')
const layoutCss = readFileSync(new URL('../src/styles/layout-system.css', import.meta.url), 'utf8')
const css = `${baseCss}\n${layoutCss}`
const app = readFileSync(new URL('../src/App.vue', import.meta.url), 'utf8')
const theme = readFileSync(new URL('../src/lib/theme.ts', import.meta.url), 'utf8')
const widgetHost = readFileSync(new URL('../src/components/widgets/WidgetHost.vue', import.meta.url), 'utf8')
const weather = readFileSync(new URL('../src/modules/core/weather/WeatherWidget.vue', import.meta.url), 'utf8')

test('the four current visual presets have their own animated background layers', () => {
  assert.equal(VISUAL_PRESETS.length, 4)
  assert.deepEqual(VISUAL_PRESETS.map((preset) => preset.id), ['nebula', 'abyss', 'ember', 'moonlit'])
  for (const preset of VISUAL_PRESETS) {
    assert.ok(css.includes(":root[data-visual-preset='" + preset.id + "']"))
    assert.ok(css.includes(":root[data-visual-preset='" + preset.id + "']:not([data-wallpaper='true']) .ambient-backdrop::after"))
  }
  for (const animation of ['nebula-drift', 'abyss-current', 'ember-drift', 'moon-mist']) assert.ok(css.includes("@keyframes " + animation))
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
  const backgroundIndex = app.indexOf('<div class="ambient-backdrop" aria-hidden="true">')
  const shellIndex = app.indexOf('<div class="app-shell"')
  assert.ok(backgroundIndex >= 0 && shellIndex > backgroundIndex)
  assert.ok(app.includes('<ObservatoryArtwork />'))
  assert.ok(app.includes('<AtelierArtwork />'))
  assert.ok(!widgetHost.includes('ambient-backdrop'))
})


test('shortcut pointer response is event-driven, mouse/pen-only, touch-safe and keyboard-visible', () => {
  const bookmarks = readFileSync(new URL('../src/modules/workspace/bookmarks/BookmarksWidget.vue', import.meta.url), 'utf8')
  assert.ok(bookmarks.includes('@pointermove="updatePointerSurface"'))
  assert.ok(bookmarks.includes('@pointerleave="resetPointerSurface"'))
  const pointer = readFileSync(new URL('../src/lib/pointer-surface.ts', import.meta.url), 'utf8')
  assert.ok(pointer.includes("event.pointerType !== 'mouse' && event.pointerType !== 'pen'"))
  assert.ok(css.includes('@media (hover: hover) and (pointer: fine)'))
  assert.ok(css.includes('.shortcut-card:focus-visible'))
  assert.ok(css.includes('.shortcut-card::after'))
})


test('Hero and Weather share one compact row before and after weather data loads', () => {
  assert.ok(css.includes('align-self: stretch'))
  assert.ok(css.includes('min-height: 112px'))
  assert.ok(css.includes('.home-layout-grid > .home-widget.widget-hero > .widget-host'))
  assert.ok(css.includes('.home-layout-grid > .home-widget.widget-weather > .widget-host'))
  const hero = readFileSync(new URL('../src/modules/core/hero/HeroWidget.vue', import.meta.url), 'utf8')
  const weather = readFileSync(new URL('../src/modules/core/weather/WeatherWidget.vue', import.meta.url), 'utf8')
  assert.ok(hero.includes('class="hero-time-block"'))
  assert.ok(weather.includes('weather-placeholder'))
  assert.ok(weather.includes('<details class="weather-details">'))
  assert.ok(weather.includes('天气详情 · 未来 5 日 · 修改城市'))
  assert.ok(weather.includes('class="weather-search"'))
})

test('content-heavy controls stay compact until the user opens or expands them', () => {
  // `.shortcut-widget`（旧快捷入口组件）已随 Spatial Life 重构删除，
  // 书签预览现在由 `.bookmark-launcher-card` 承担，几何定义在 home-redesign.css。
  const homeCss = readFileSync(new URL('../src/styles/home-redesign.css', import.meta.url), 'utf8')
  assert.ok(css.includes('grid-auto-rows: min-content'))
  assert.ok(css.includes('.search-panel'))
  assert.ok(homeCss.includes('.bookmark-launcher-card'))
  assert.match(homeCss, /\.bookmark-launcher-card\s*\{[^}]*min-height:\s*72px/)
  // 紧凑/密集两档必须继续压缩书签卡片，而不是让页面无限增高
  assert.match(homeCss, /\.home-fit-compact \.bookmark-launcher-card\s*\{[^}]*min-height:\s*54px/)
  assert.match(homeCss, /\.home-fit-dense \.bookmark-launcher-card\s*\{[^}]*min-height:\s*46px/)
})

