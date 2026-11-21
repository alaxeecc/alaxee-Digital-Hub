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


test('Home owns a distinct mineral palette with light and dark variants', () => {
  const signature = css.slice(css.lastIndexOf('/* HOME SIGNATURE'))
  assert.match(signature, /--home-copper:\\s*#e7b77f/)
  assert.match(signature, /--home-jade:\\s*#8acbb2/)
  assert.match(signature, /:root\\[data-theme='light'\\] #app \\.app-shell-home/)
  assert.match(signature, /--surface:\\s*rgba\\(255, 252, 244, \\.78\\)/)
  assert.match(signature, /data-visual-preset='nebula'\\]:not\\(\\[data-wallpaper='true'\\]\\):has\\(\\.app-shell-home\\)/)
  assert.match(signature, /data-wallpaper='true'/)
})

test('Home signature changes the ambient canvas and primary Home surfaces', () => {
  const signature = css.slice(css.lastIndexOf('/* HOME SIGNATURE'))
  assert.match(signature, /\\.ambient-backdrop::before[\\s\\S]*?linear-gradient\\(132deg, #071916/)
  assert.match(signature, /\\.search-module::after/)
  assert.match(signature, /\\.search-submit[\\s\\S]*?linear-gradient\\(145deg, #f0c58f, #bd8052\\)/)
  assert.match(signature, /\\.hero-card[\\s\\S]*?linear-gradient\\(125deg, #203b31, #102720 72%\\)/)
  assert.match(signature, /\\.weather-card[\\s\\S]*?linear-gradient\\(145deg, #1c4037, #102923 76%\\)/)
  assert.match(signature, /\\.shortcut-widget \\.shortcut-card:hover/)
  assert.match(signature, /content: 'XEE'/)
})

test('Home signature keeps responsive fit modes, focus visibility and reduced motion', () => {
  const signature = css.slice(css.lastIndexOf('/* HOME SIGNATURE'))
  assert.match(signature, /\\.search-panel:focus-within[\\s\\S]*?box-shadow:/)
  assert.match(signature, /@media \\(max-width:\\s*900px\\)/)
  assert.match(signature, /@media \\(max-width:\\s*600px\\)/)
  assert.match(signature, /home-fit-compact \\.search-module/)
  assert.match(signature, /home-fit-dense \\.search-module/)
  assert.match(signature, /prefers-reduced-motion:\\s*reduce/)
  assert.doesNotMatch(signature, /\\.search-module\\s*\\{[^}]*overflow:\\s*hidden/s)
})
