import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [homePage, layoutCss] = await Promise.all([
  readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/layout-system.css', import.meta.url), 'utf8'),
])

test('Home uses natural document scrolling instead of a clipped fixed-height desktop shell', () => {
  assert.match(layoutCss, /\.app-shell\.app-shell-home\s*\{[^}]*height:\s*auto;[^}]*min-height:\s*100vh;[^}]*min-height:\s*100dvh;[^}]*overflow:\s*visible/s)
  assert.match(layoutCss, /\.app-shell\.app-shell-home > \.main-content\s*\{[^}]*min-height:\s*auto;[^}]*overflow:\s*visible/s)
  assert.doesNotMatch(layoutCss, /\.app-shell\.app-shell-home\s*\{\s*height:\s*100vh;\s*height:\s*100dvh/s)
  assert.doesNotMatch(layoutCss, /\.app-shell\.app-shell-home > \.main-content\s*\{[^}]*overflow:\s*hidden/s)
})

test('Home does not shrink or hide content to force every feature into one viewport', () => {
  assert.doesNotMatch(homePage, /homeFitLevel|home-fit-compact|home-fit-dense|data-home-fit-level|scheduleHomeFitCheck/)
  assert.match(homePage, /gridColumn: `span \${widget\.span}`/)
  assert.ok(layoutCss.includes('normal document flow at every viewport size'))
})
