import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8')
const layoutSource = await readFile(new URL('../src/lib/layout.ts', import.meta.url), 'utf8')
const widgetContract = await readFile(new URL('../src/core/modules/contract.ts', import.meta.url), 'utf8')
const homePage = await readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8')
const layout = await readFile(new URL('../src/styles/layout-system.css', import.meta.url), 'utf8')
const weather = await readFile(new URL('../src/modules/core/weather/WeatherWidget.vue', import.meta.url), 'utf8')
const settingsPage = await readFile(new URL('../src/pages/SettingsPage.vue', import.meta.url), 'utf8')

test('the responsive layout system loads after the visual theme stylesheet', () => {
  assert.ok(main.indexOf("./styles/main.css") < main.indexOf("./styles/layout-system.css"))
})

test('shared page frame expands fluidly while retaining readable outer gutters', () => {
  assert.match(layout, /\.main-content[\s\S]*?width: min\(1680px/)
  assert.match(layout, /\.topbar,[\s\S]*?max-width: 1680px/)
})

test('Hero and Weather remain equal-height and fill their saved desktop grid spans', () => {
  assert.match(layout, /widget-hero,[\s\S]*?widget-weather\s*\{[\s\S]*?align-self: stretch/)
  assert.match(layout, /widget-hero\s*\{[\s\S]*?max-width: none;[\s\S]*?justify-self: stretch/)
  assert.match(layout, /widget-weather\s*\{[\s\S]*?max-width: none;[\s\S]*?justify-self: stretch/)
  assert.doesNotMatch(layout, /widget-(?:hero|weather)[^}]*max-width:\s*(?:500|520|320)px/)
  assert.ok(layout.includes('.widget-host > *'))
  assert.match(layout, /min-height: 112px/)
  assert.match(weather, /<details class="weather-details">/)
  assert.ok(weather.includes("weather-placeholder"))
})

test('Home search, bookmarks and Workspace share the responsive outer grid edges', () => {
  for (const widget of ['search', 'bookmarks', 'workspace']) {
    const pattern = new RegExp('\\.home-layout-grid > \\.home-widget\\.widget-' + widget + '\\s*\\{[^}]*max-width:\\s*none;[^}]*justify-self:\\s*stretch')
    assert.match(layout, pattern)
  }
  assert.match(layout, /grid-auto-rows:\s*min-content/)
})

test('workspace cards form a balanced two-column layout with a compact account card', () => {
  assert.match(layout, /\.workspace-grid > \.todo-panel,[\s\S]*?\.workspace-grid > \.notes-panel\s*\{\s*grid-column: span 6/)
  assert.match(layout, /\.workspace-grid > \.account-panel\s*\{\s*grid-column: 5 \/ span 4/)
  assert.match(layout, /\.bookmark-managed-item\s*\{[\s\S]*?min-height: 100px/)
})

test('Settings uses a responsive master-detail category rail and one focused content panel', () => {
  assert.match(layout, /\.settings-shell\s*\{[\s\S]*?grid-template-columns: 224px minmax\(0, 1fr\)/)
  assert.match(layout, /\.settings-nav\s*\{[\s\S]*?position: sticky/)
  assert.match(layout, /\.settings-grid\s*\{[\s\S]*?display: flex;[\s\S]*?flex-direction: column/)
  assert.match(layout, /\.settings-grid > \.content-card\s*\{[\s\S]*?width: 100%/)
  assert.match(settingsPage, /aria-label="设置分类"/)
  assert.match(settingsPage, /v-show="activeSettingsSection === 'appearance'"/)
  assert.match(settingsPage, /v-show="activeSettingsSection === 'search'"/)
})

test('Home 7/5 composition is supported by layout types, normalization and the width editor', () => {
  const spanContract = 'export type WidgetSpan = 4 | 5 | 6 | 7 | 8 | 12'
  assert.ok(layoutSource.includes(spanContract))
  assert.ok(widgetContract.includes(spanContract))
  assert.ok(layoutSource.includes('const validSpans: WidgetSpan[] = [4, 5, 6, 7, 8, 12]'))
  assert.ok(homePage.includes('if ([4, 5, 6, 7, 8, 12].includes(value))'))
  assert.ok(homePage.includes('<option :value="7">略宽</option>'))
  assert.ok(homePage.includes('<option :value="5">略窄</option>'))
})

test('mobile layouts collapse to a single column without horizontal overflow', () => {
  assert.match(layout, /@media \(max-width: 760px\)[\s\S]*?grid-template-columns: minmax\(0, 1fr\)/)
  assert.ok(layout.includes('width: min(100% - 24px, 680px)'))
})
