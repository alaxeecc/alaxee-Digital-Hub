import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [baseCss, layoutCss, homeCss] = await Promise.all([
  readFile(new URL('../src/styles/main.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/layout-system.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/home-redesign.css', import.meta.url), 'utf8'),
])
const css = `${baseCss}\n${layoutCss}`
const hero = await readFile(new URL('../src/modules/core/hero/HeroWidget.vue', import.meta.url), 'utf8')
const weather = await readFile(new URL('../src/modules/core/weather/WeatherWidget.vue', import.meta.url), 'utf8')

test('homepage Hero keeps greeting and clock in a compact two-column card', () => {
  assert.match(hero, /class="hero-time-block"/)
  assert.match(css, /\.home-layout-grid > \.home-widget\.widget-hero \.hero-card\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0, 1fr\) auto/)
  assert.match(css, /\.home-layout-grid > \.home-widget\.widget-hero \.hero-time-block\s*\{[\s\S]*?text-align:\s*right/)
  assert.match(css, /font-variant-numeric:\s*tabular-nums lining-nums/)
  assert.doesNotMatch(hero, /class="hero-aside"/)
})

test('hero and weather share a compact stretched row through WidgetHost', () => {
  assert.match(css, /\.home-layout-grid > \.home-widget\.widget-hero,[\s\S]*?\.home-widget\.widget-weather\s*\{[\s\S]*?align-self:\s*stretch/)
  assert.match(css, /\.home-layout-grid > \.home-widget\.widget-hero > \.widget-host,[\s\S]*?\.home-layout-grid > \.home-widget\.widget-weather > \.widget-host\s*\{[\s\S]*?display:\s*flex/)
  assert.match(css, /\.home-layout-grid > \.home-widget\.widget-hero \.hero-card,[\s\S]*?\.home-layout-grid > \.home-widget\.widget-weather \.weather-card/)
  assert.match(css, /min-height:\s*112px/)
})

test('other homepage widgets keep content-driven heights', () => {
  assert.match(homeCss, /\.bookmark-launcher\s*\{[\s\S]*?min-width:\s*0/)
  assert.match(css, /\.home-layout-grid > \.home-widget\.widget-workspace \.workspace-teaser\s*\{[\s\S]*?height:\s*auto/)
  assert.match(css, /grid-auto-rows:\s*min-content/)
})

test('weather details and city editing stay collapsed outside the first-screen summary', () => {
  assert.match(weather, /<details class="weather-details">/)
  assert.match(weather, /<summary>天气详情 · 未来 5 日 · 修改城市<\/summary>/)
  assert.ok(weather.indexOf('<details class="weather-details">') < weather.indexOf('<form class="weather-search"'))
  assert.match(css, /\.weather-details summary\s*\{[\s\S]*?cursor:\s*pointer/)
  assert.match(css, /\.home-layout-grid > \.home-widget\.widget-weather \.weather-search input,[\s\S]*?height:\s*24px/)
  assert.match(css, /\.weather-details-body \.weather-forecast\s*\{[\s\S]*?grid-template-columns:\s*repeat\(5, minmax\(0, 1fr\)\)/)
})

test('home and Workspace cards use a shared stretch alignment contract', () => {
  const finalCardRules = css.slice(css.lastIndexOf('/* Consistent card geometry:'))
  assert.match(finalCardRules, /\.home-layout-grid\s*\{[^}]*align-items:\s*stretch/)
  assert.match(finalCardRules, /\.home-layout-grid > \.home-widget\s*\{[^}]*display:\s*flex/)
  assert.match(finalCardRules, /\.workspace-grid\s*\{[^}]*align-items:\s*stretch/)
  assert.match(finalCardRules, /\.workspace-grid > \.content-card\s*\{[^}]*align-self:\s*stretch/)
  assert.match(finalCardRules, /\.workspace-overview > \.workspace-stat\s*\{[^}]*min-height:\s*112px/)
  // `.bookmark-launcher-card` 的基础几何定义在 home-redesign.css（Home 专属层），
  // 不在 layout-system.css 的「Consistent card geometry」段里，因此这里对两份样式一起断言。
  assert.match(css + homeCss, /\.bookmark-launcher-card\s*\{[\s\S]*?min-height:\s*72px/)
  assert.match(finalCardRules, /\.bookmark-managed-item\s*\{[^}]*height:\s*136px/)
})
