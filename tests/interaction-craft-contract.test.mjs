import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const css = read('../src/styles/interaction-craft.css')
const pointer = read('../src/lib/pointer-surface.ts')

test('pointer response is local, event-driven and does not create a global animation loop', () => {
  assert.ok(pointer.includes('event.currentTarget'))
  assert.ok(pointer.includes('getBoundingClientRect'))
  assert.ok(pointer.includes("event.pointerType !== 'mouse'"))
  assert.ok(pointer.includes('resetPointerSurface'))
  assert.doesNotMatch(pointer, /requestAnimationFrame|setInterval|setTimeout|document\.addEventListener/)
})

test('each primary Home surface has its own pointer interaction hooks', () => {
  const hero = read('../src/modules/core/hero/HeroWidget.vue')
  const weather = read('../src/modules/core/weather/WeatherWidget.vue')
  const search = read('../src/modules/core/search/SearchWidget.vue')
  const bookmarks = read('../src/modules/workspace/bookmarks/BookmarksWidget.vue')
  const workspace = read('../src/modules/workspace/focus/WorkspaceWidget.vue')

  for (const source of [hero, weather, search, bookmarks, workspace]) {
    assert.ok(source.includes('@pointermove="updatePointerSurface"'))
    assert.ok(source.includes('@pointerleave="resetPointerSurface"'))
  }
})

test('brand, navigation, weather, search, shortcuts and workspace have distinct motion signatures', () => {
  for (const signature of [
    'hero-clock-glimmer',
    'weather-orbit-turn',
    'weather-glyph-float',
    'search-icon-awaken',
    'shortcut-favorite-twinkle',
    'workspace-focus-item:hover',
    'alaxee-logo__symbol',
    'nav-link:nth-child(4)',
  ]) assert.ok(css.includes(signature), `missing interaction signature: ${signature}`)
})

test('all local pointer lights remain layered inside their own surface', () => {
  for (const selector of [
    '.hero-pointer-aura',
    '.weather-pointer-aura',
    '.search-pointer-aura',
    '.workspace-pointer-aura',
    '.bookmark-launcher-pointer-aura',
    '.workspace-focus-item::before',
  ]) assert.ok(css.includes(selector), `missing local surface layer: ${selector}`)
})

test('motion-off and operating-system reduced-motion preferences are respected', () => {
  assert.ok(css.includes(":root[data-motion='off']"))
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'))
  assert.ok(css.includes('animation: none !important'))
  assert.ok(css.includes('transition: none !important'))
})
