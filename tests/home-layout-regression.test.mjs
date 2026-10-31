import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const css = await readFile(new URL('../src/styles/main.css', import.meta.url), 'utf8')
const hero = await readFile(new URL('../src/modules/core/hero/HeroWidget.vue', import.meta.url), 'utf8')
const weather = await readFile(new URL('../src/modules/core/weather/WeatherWidget.vue', import.meta.url), 'utf8')

test('homepage Hero places the greeting and clock on opposite sides of a compact card', () => {
  assert.match(hero, /class="hero-time-block"/)
  assert.match(css, /\.hero-card\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0, 1fr\) auto/)
  assert.match(css, /\.hero-time-block\s*\{[\s\S]*?text-align:\s*right/)
  assert.match(css, /font-variant-numeric:\s*tabular-nums lining-nums/)
  assert.doesNotMatch(hero, /class="hero-aside"/)
})

test('hero and weather roots stretch together through the WidgetHost wrapper', () => {
  assert.match(css, /\.home-widget\.widget-hero,[\s\S]*?\.home-widget\.widget-weather\s*\{[\s\S]*?align-self:\s*stretch/)
  assert.match(css, /\.home-widget\.widget-hero \.widget-host\s*\{[\s\S]*?display:\s*flex/)
  assert.match(css, /\.home-widget\.widget-weather \.widget-host\s*\{[\s\S]*?display:\s*flex/)
  assert.match(css, /\.home-widget\.widget-hero \.widget-host > \.hero-card,[\s\S]*?\.home-widget\.widget-weather \.widget-host > \.weather-card/)
  assert.match(css, /min-height:\s*142px/)
})

test('other homepage widgets keep intrinsic height instead of forced row stretching', () => {
  assert.match(css, /\.home-widget\s*\{\s*align-self:\s*start/)
  assert.match(css, /\.workspace-teaser\s*\{\s*height:\s*auto/)
})

test('weather details remain collapsed by default so async data does not expand the paired row', () => {
  assert.match(weather, /<details class="weather-details">/)
  assert.match(weather, /<summary>详细天气 · 未来 5 日<\/summary>/)
  assert.match(css, /\.weather-details summary\s*\{[\s\S]*?cursor:\s*pointer/)
  assert.match(css, /\.widget-weather \.weather-search\s*\{[\s\S]*?margin-top:\s*auto/)
  assert.match(css, /\.weather-details-body \.weather-forecast\s*\{[\s\S]*?grid-template-columns:\s*repeat\(5, minmax\(0, 1fr\)\)/)
})
