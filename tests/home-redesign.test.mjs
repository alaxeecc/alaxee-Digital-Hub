import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [layout, home, search, bookmarks, css, main] = await Promise.all([
  readFile(new URL('../src/lib/layout.ts', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/core/search/SearchWidget.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/workspace/bookmarks/BookmarksWidget.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/home-redesign.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/main.ts', import.meta.url), 'utf8'),
])

test('the default Home composition puts search first and keeps supporting modules visible', () => {
  const balanced = layout.slice(layout.indexOf('balanced: {'), layout.indexOf('minimal: {'))
  assert.ok(balanced.indexOf("id: 'search'") < balanced.indexOf("id: 'hero'"))
  assert.ok(balanced.indexOf("id: 'hero'") < balanced.indexOf("id: 'weather'"))
  assert.ok(balanced.includes("id: 'bookmarks', visible: true, span: 8"))
  assert.ok(balanced.includes("id: 'workspace', visible: true, span: 4"))
  assert.match(home, /hero: 8,\s*weather: 4/)
})

test('only exact untouched defaults migrate; edited layout order and widths remain intact', () => {
  assert.match(layout, /untouchedBalancedProfiles/)
  assert.match(layout, /item\.id === expected\[0\] && item\.visible === true && Number\(item\.span\) === expected\[1\]/)
  assert.match(layout, /if \(untouchedBalancedDefault\) return cloneLayout\(base\)/)
})

test('the search stays keyboard-accessible and keeps the existing autofocus and submit contracts', () => {
  assert.match(search, /alaxee:app-startup-ready/)
  assert.match(search, /alaxee:home-startup-ready/)
  assert.match(search, /aria-label="搜索网页或输入网址"/)
  assert.match(search, /@submit\.prevent="submitSearch"/)
  assert.match(search, /class="search-module"/)
  assert.match(search, /下一站，去哪里？/)
  assert.match(search, /@pointermove="updatePointerSurface"/)
})

test('guest shortcuts are not described as empty while sample shortcuts are rendered', () => {
  assert.match(home, /guestBookmarks: Bookmark\[\]/)
  assert.match(bookmarks, /v-else-if="!isLoggedIn && !items\.length"/)
  assert.match(bookmarks, /servicesOverflowCount/)
})

test('Home uses its lightweight material layer after the shared theme CSS', () => {
  assert.ok(main.indexOf("./styles/visual-materials.css") < main.indexOf("./styles/home-redesign.css"))
  assert.match(css, /backdrop-filter:\s*none/)
  assert.match(css, /grid-template-columns:\s*minmax\(190px, \.72fr\) minmax\(0, 1\.8fr\)/)
  assert.match(css, /@media \(max-width: 900px\)/)
  assert.match(css, /@media \(max-width: 600px\)/)
  assert.match(css, /prefers-reduced-motion:\s*reduce/)
  assert.doesNotMatch(css, /backdrop-filter:\s*blur/)
})

test('the redesigned Home preserves measured compact and dense desktop fit modes', () => {
  assert.match(css, /home-view\.home-fit-compact/)
  assert.match(css, /home-view\.home-fit-dense/)
  assert.match(css, /home-fit-compact \.search-module-heading h2/)
  assert.match(css, /home-fit-dense \.home-layout-grid > \.home-widget\.widget-hero/)
  assert.match(css, /max-height:\s*860px/)
})

test('the Home search focus halo is not clipped by its ambient highlight layer', () => {
  const refinement = css.slice(css.lastIndexOf('/* Focused visual refinement'))
  const searchModuleRule = refinement.match(/#app \.app-shell-home \.search-module \{([\s\S]*?)\n\}/)?.[1]
  const ambientRule = refinement.match(/#app \.app-shell-home \.search-module::before \{([\s\S]*?)\n\}/)?.[1]

  assert.ok(searchModuleRule)
  assert.doesNotMatch(searchModuleRule, /overflow:\s*hidden/)
  assert.ok(ambientRule)
  assert.match(ambientRule, /inset:\s*0;/)
  assert.match(ambientRule, /border-radius:\s*inherit;/)
  assert.doesNotMatch(ambientRule, /\b(?:top|right|width|aspect-ratio)\s*:/)
  assert.match(refinement, /\.search-panel:focus-within\s*\{[\s\S]*?box-shadow:/)
})


test('the Home search surface uses a centered spotlight composition with responsive fit fallbacks', () => {
  const composition = css.slice(css.lastIndexOf('/* Home composition pass'))
  assert.match(composition, /\.search-module\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/)
  assert.match(composition, /\.search-module\s*\{[\s\S]*?text-align:\s*center/)
  assert.match(composition, /\.search-module-heading\s*\{[\s\S]*?margin-inline:\s*auto/)
  assert.match(composition, /\.search-panel\s*\{[\s\S]*?width:\s*min\(100%,\s*920px\)/)
  assert.match(composition, /home-fit-compact \.search-module/)
  assert.match(composition, /home-fit-dense \.search-module/)
  assert.match(composition, /@media \(max-width:\s*600px\)/)
  assert.match(composition, /prefers-reduced-motion:\s*reduce/)
})

test('the Home hero and shortcut cards receive stronger but still theme-aware hierarchy', () => {
  const composition = css.slice(css.lastIndexOf('/* Home composition pass'))
  assert.match(composition, /\.hero-card::after\s*\{[\s\S]*?opacity:\s*\.12/)
  assert.match(composition, /\.weather-main strong\s*\{[\s\S]*?font-size:/)
  assert.match(composition, /\.shortcut-widget \.shortcut-icon\s*\{[\s\S]*?width:\s*38px/)
  assert.match(composition, /\.shortcut-widget \.shortcut-card\s*\{[\s\S]*?min-height:\s*66px/)
  assert.match(composition, /\.personal-service-card\s*\{[\s\S]*?min-height:\s*54px/)
})
