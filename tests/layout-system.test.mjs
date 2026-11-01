import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8')
const layout = await readFile(new URL('../src/styles/layout-system.css', import.meta.url), 'utf8')
const weather = await readFile(new URL('../src/modules/core/weather/WeatherWidget.vue', import.meta.url), 'utf8')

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
  assert.match(layout, /widget-workspace\s*\{[\s\S]*?max-width: 860px/)
})

test('workspace cards form a balanced two-column layout with a compact account card', () => {
  assert.match(layout, /\.workspace-grid > \.todo-panel,[\s\S]*?\.workspace-grid > \.notes-panel\s*\{\s*grid-column: span 6/)
  assert.match(layout, /\.workspace-grid > \.account-panel\s*\{\s*grid-column: 5 \/ span 4/)
  assert.match(layout, /\.bookmark-managed-item\s*\{[\s\S]*?min-height: 100px/)
})

test('settings cards use balanced columns and backup no longer fills a whole row', () => {
  assert.match(layout, /\.settings-grid > \.content-card\s*\{\s*grid-column: span 6/)
  assert.match(layout, /\.settings-grid > \.backup-card\s*\{\s*grid-column: span 6/)
  assert.match(layout, /\.content-card\s*\{[\s\S]*?padding: 18px/)
})

test('mobile layouts collapse to a single column without horizontal overflow', () => {
  assert.match(layout, /@media \(max-width: 760px\)[\s\S]*?grid-template-columns: minmax\(0, 1fr\)/)
  assert.ok(layout.includes('width: min(100% - 24px, 680px)'))
})
