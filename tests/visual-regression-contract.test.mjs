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

test('the four current visual presets drive the shared ambient backdrop', () => {
  // 阶段 2 起视觉预设统一由 alaxee-kit 的四套 token 表达
  // （xi / dusk / glass / alaxee，落在 <html data-ax-theme> 上）。
  // 旧的 nebula/abyss/ember/moonlit 皮肤层已整体删除 —— 它们各自复写
  // 一套硬编码色板，是「kit 接进来了、页面却还是旧蓝紫」的根因。
  // 这条测试改为验证：氛围层读的是品牌 token，而不是某一套写死的颜色。
  assert.equal(VISUAL_PRESETS.length, 4)
  assert.ok(css.includes('.ambient-backdrop::before'))
  assert.ok(css.includes('.ambient-backdrop::after'))
  for (const token of ['--ax-sakura', '--ax-gold', '--ax-peach', '--ax-grad-sky']) {
    assert.ok(css.includes(`var(${token}`), `氛围层应读取 ${token}`)
  }
  assert.ok(css.includes('@keyframes alaxee-ambient-drift'))
  assert.ok(css.includes('@keyframes alaxee-particle-float'))
  // 不允许任何旧预设 id 再出现在样式里
  for (const legacy of ['nebula', 'abyss', 'ember', 'moonlit', 'observatory', 'atelier']) {
    assert.ok(!css.includes(`data-visual-preset='${legacy}'`), `旧预设 ${legacy} 的样式应已删除`)
  }
})

test('light theme and shared glass surface tokens remain available', () => {
  // 旧的深浅二元主题已被四套预设取代；data-theme 仅作为
  // 「当前是否为浅色」的兼容标记保留（由 theme.ts 同步写入）。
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
  // 氛围层必须留在 app shell 级别，不能下沉到单个组件里
  // （否则每个模块会各自再叠一层背景，性能和观感都会失控）。
  assert.ok(!widgetHost.includes('ambient-backdrop'))
  // 旧预设的两个艺术层组件已删除，不应再被挂载
  assert.ok(!app.includes('ObservatoryArtwork'))
  assert.ok(!app.includes('AtelierArtwork'))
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

