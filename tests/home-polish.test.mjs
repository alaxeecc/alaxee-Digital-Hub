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

test('the redesigned Home keeps a compact feature row and turns service data into progressive disclosure', async () => {
  assert.match(styles, /widget-hero \.hero-card::before/)
  assert.match(styles, /\.search-module\s*\{[^}]*grid-template-columns/)
  assert.match(styles, /widget-search \.search-panel\s*\{[^}]*height:\s*62px/)
  assert.match(styles, /\.shortcut-widget \.shortcut-card\s*\{[^}]*min-height:\s*60px/)
  assert.match(styles, /shortcut-widget:has\(\.personal-services-block\)[\s\S]*?grid-template-columns: minmax\(230px, \.75fr\) minmax\(0, 1\.25fr\)/)

  const home = await readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8')
  const bookmarks = await readFile(new URL('../src/modules/workspace/bookmarks/BookmarksWidget.vue', import.meta.url), 'utf8')
  assert.ok(home.includes('personalServices.value.slice(0, 3)'))
  assert.ok(home.includes('servicesOverflowCount: Math.max(0, personalServices.value.length - 3)'))
  assert.ok(home.includes('selectFocusTodos(homeTodos.value, 2)'))
  assert.ok(home.includes('.filter((note) => note.is_pinned).slice(0, 1)'))
  assert.match(styles, /@media \(min-width: 901px\) and \(max-width: 1200px\)[\s\S]*?workspace-focus-columns\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\)/)
  assert.ok(bookmarks.includes('servicesOverflowCount'))
  assert.ok(bookmarks.includes('to="/workspace" class="personal-services-more"'))
})

test('short desktop viewports compact and recompose Home to account for browser chrome', () => {
  const compactStyles = styles.slice(
    styles.indexOf('@media (min-width: 901px) and (max-height: 1100px)'),
    styles.indexOf('@media (min-width: 901px) and (max-height: 720px)'),
  )
  assert.match(compactStyles, /\.home-view\s*\{[^}]*padding-top:\s*8px/)
  assert.match(compactStyles, /min-height:\s*128px/)
  assert.match(compactStyles, /height:\s*50px/)
  assert.doesNotMatch(compactStyles, /overflow-y:\s*(?:hidden|clip)|height:\s*100dvh/)
  assert.match(styles, /@media \(min-width: 1201px\) and \(max-height: 1100px\)[\s\S]*?widget-hero\s*\{[^}]*grid-column: 1 \/ span 7 !important;\s*grid-row: 1 \/ span 2/)
  assert.match(styles, /widget-search\s*\{[^}]*grid-column: 8 \/ span 5 !important;\s*grid-row: 1/)
  assert.match(styles, /shortcut-widget:has\(\.personal-services-block\)\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\)/)
  assert.match(styles, /--alaxee-glass-surface: rgba\(16, 24, 43, \.88\)/)
  assert.match(styles, /:root\[data-theme='light'\] #app \.app-shell-home[\s\S]*?--alaxee-glass-surface: rgba\(247, 249, 255, \.91\)/)
  assert.match(styles, /@media \(min-width: 901px\) and \(max-height: 720px\)[\s\S]*?min-height:\s*112px/)
})

test('home refresh includes tablet, mobile, narrow-phone and reduced-motion treatments', () => {
  for (const rule of ['@media (max-width: 900px)', '@media (max-width: 600px)', '@media (max-width: 380px)', '@media (prefers-reduced-motion: reduce)']) {
    assert.ok(styles.includes(rule), `missing responsive/accessibility rule: ${rule}`)
  }
  assert.match(styles, /max-width:\s*380px[\s\S]*?grid-template-columns:\s*1fr/)
  assert.match(styles, /prefers-reduced-motion:\s*reduce[\s\S]*?transition:\s*none/)
})
