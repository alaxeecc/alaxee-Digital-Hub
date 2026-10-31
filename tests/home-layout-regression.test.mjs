import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const css = await readFile(new URL('../src/styles/main.css', import.meta.url), 'utf8')

test('homepage clock is centered and reserves space for the final digit', () => {
  assert.match(css, /\.hero-card \.clock-display\s*\{[\s\S]*?text-align:\s*center[\s\S]*?padding:\s*0\s*\.24em[\s\S]*?overflow:\s*visible/)
  assert.match(css, /font-variant-numeric:\s*tabular-nums lining-nums/)
})

test('hero and weather widgets stretch together in the same grid row', () => {
  assert.match(css, /\.home-widget\.widget-hero,[\s\S]*?\.home-widget\.widget-weather\s*\{[\s\S]*?align-self:\s*stretch/)
  assert.match(css, /\.home-widget\.widget-hero\s*>\s*\.hero-card,[\s\S]*?\.home-widget\.widget-weather\s*>\s*\.weather-card/)
})

test('other homepage widgets use content height instead of forced row stretching', () => {
  assert.match(css, /\.home-widget:not\(\.widget-hero\):not\(\.widget-weather\)\s*>\s*\*\s*\{\s*height:\s*auto/)
  assert.match(css, /\.workspace-teaser\s*\{\s*height:\s*auto/)
})

test('weather content spacing is compacted to prevent late data from expanding only one card', () => {
  assert.match(css, /\.widget-weather \.weather-card\s*\{[\s\S]*?display:\s*flex[\s\S]*?overflow:\s*hidden/)
  assert.match(css, /\.widget-weather \.weather-forecast-day\s*\{[\s\S]*?padding:\s*3px 1px/)
})
