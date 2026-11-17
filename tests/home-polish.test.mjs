import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [styles, app, main] = await Promise.all([
  readFile(new URL('../src/styles/home-polish.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/App.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/main.ts', import.meta.url), 'utf8'),
])

test('home refresh is isolated to the Home shell and is loaded after existing style systems', () => {
  assert.ok(app.includes('app-shell-home'))
  assert.ok(styles.includes('#app .app-shell-home'))
  assert.ok(main.indexOf("./styles/interaction-craft.css") < main.indexOf("./styles/home-polish.css"))
  assert.ok(styles.includes('var(--accent)'))
  assert.ok(styles.includes('var(--alaxee-glass-surface)'))
})

test('home refresh improves the main information hierarchy and touch targets', () => {
  assert.match(styles, /\.hero-card \.clock-display\s*\{[^}]*font-size:\s*clamp\(58px/)
  assert.match(styles, /widget-search \.search-panel\s*\{[^}]*height:\s*72px/)
  assert.match(styles, /\.shortcut-widget \.shortcut-card\s*\{[^}]*min-height:\s*72px/)
  assert.match(styles, /\.weather-current-emoji\s*\{[^}]*width:\s*48px/)
})

test('home refresh includes tablet, mobile, narrow-phone and reduced-motion treatments', () => {
  for (const rule of ['@media (max-width: 900px)', '@media (max-width: 760px)', '@media (max-width: 420px)', '@media (prefers-reduced-motion: reduce)']) {
    assert.ok(styles.includes(rule), `missing responsive/accessibility rule: ${rule}`)
  }
  assert.match(styles, /max-width:\s*420px[\s\S]*?grid-template-columns:\s*1fr/)
  assert.match(styles, /prefers-reduced-motion:\s*reduce[\s\S]*?transition:\s*none/)
})
