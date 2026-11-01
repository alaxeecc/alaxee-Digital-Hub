import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8')
const layout = await readFile(new URL('../src/styles/layout-system.css', import.meta.url), 'utf8')
const weather = await readFile(new URL('../src/modules/core/weather/WeatherWidget.vue', import.meta.url), 'utf8')
const settingsPage = await readFile(new URL('../src/pages/SettingsPage.vue', import.meta.url), 'utf8')

test('the responsive layout system loads after the visual theme stylesheet', () => {
  assert.ok(main.indexOf("./styles/main.css") < main.indexOf("./styles/layout-system.css"))
})

test('shared page widths are capped rather than expanding to ultrawide screens', () => {
  assert.match(layout, /\.main-content[\s\S]*?width: min\(1240px/)
  assert.match(layout, /\.topbar,[\s\S]*?max-width: 1240px/)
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

test('other homepage widgets use content-driven height and deliberate content widths', () => {
  assert.match(layout, /home-layout-grid > \.home-widget\s*\{[\s\S]*?align-self: start/)
  assert.match(layout, /widget-search\s*\{[\s\S]*?max-width: 920px/)
  assert.match(layout, /widget-bookmarks\s*\{[\s\S]*?max-width: 1120px/)
  assert.match(layout, /widget-workspace\s*\{[\s\S]*?max-width: 920px/)
  assert.match(layout, /@media \(min-width: 1800px\)[\s\S]*?widget-search\s*\{[\s\S]*?max-width: 1240px/)
  assert.match(layout, /@media \(min-width: 1800px\)[\s\S]*?widget-bookmarks\s*\{[\s\S]*?max-width: 1480px/)
  assert.match(layout, /@media \(min-width: 1800px\)[\s\S]*?widget-workspace\s*\{[\s\S]*?max-width: 1240px/)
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

test('mobile layouts collapse to a single column without horizontal overflow', () => {
  assert.match(layout, /@media \(max-width: 760px\)[\s\S]*?grid-template-columns: minmax\(0, 1fr\)/)
  assert.ok(layout.includes('width: min(100% - 24px, 680px)'))
})
