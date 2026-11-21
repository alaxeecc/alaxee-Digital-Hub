import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [layout, home, search, bookmarks, css, main, layoutCss] = await Promise.all([
  readFile(new URL('../src/lib/layout.ts', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/core/search/SearchWidget.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/workspace/bookmarks/BookmarksWidget.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/home-redesign.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/main.ts', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/layout-system.css', import.meta.url), 'utf8'),
])

test('desktop Home stays locked to one viewport while mobile Home keeps natural page flow', () => {
  assert.match(layoutCss, /\.app-shell\.app-shell-home\s*\{[^}]*height:\s*100vh[^}]*height:\s*100dvh[^}]*overflow:\s*hidden/s)
  assert.match(layoutCss, /\.app-shell\.app-shell-home > \.main-content\s*\{[^}]*overflow:\s*hidden/s)
  assert.doesNotMatch(css, /\.app-shell\.app-shell-home\s*\{[^}]*height:\s*auto/s)
})

test('the default Home composition opens with time and weather before the central search', () => {
  const balanced = layout.slice(layout.indexOf('balanced: {'), layout.indexOf('minimal: {'))
  assert.ok(balanced.indexOf("id: 'hero'") < balanced.indexOf("id: 'weather'"))
  assert.ok(balanced.indexOf("id: 'weather'") < balanced.indexOf("id: 'search'"))
  assert.ok(balanced.indexOf("id: 'search'") < balanced.indexOf("id: 'bookmarks'"))
  assert.ok(balanced.includes("id: 'bookmarks', visible: true, span: 12"))
  assert.ok(balanced.includes("id: 'workspace', visible: true, span: 12"))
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
  assert.doesNotMatch(search, /pointermove|pointerleave|pointer-surface/)
})

test('guest shortcuts are not described as empty while sample shortcuts are rendered', () => {
  assert.match(home, /guestBookmarks: Bookmark\[\]/)
  assert.match(bookmarks, /v-else class="bookmark-launcher-empty"/)
  assert.match(bookmarks, /登录后即可保存自己的常用网站/)
  assert.match(bookmarks, /action: 'add-bookmark'/)
})

test('Home uses its lightweight material layer after the shared theme CSS', () => {
  assert.ok(main.indexOf("./styles/visual-materials.css") < main.indexOf("./styles/home-redesign.css"))
  assert.match(css, /backdrop-filter:\s*none/)
  assert.match(css, /\.bookmark-launcher-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(4, minmax\(0, 1fr\)\)/)
  assert.match(css, /@media \(max-width: 900px\)/)
  assert.match(css, /@media \(max-width: 600px\)[\s\S]*?\.bookmark-launcher-grid \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/)
  assert.match(css, /prefers-reduced-motion:\s*reduce/)
  assert.match(css, /topbar \{[^}]*backdrop-filter: blur\(16px\)/s)
  assert.match(css, /search-panel \{[^}]*backdrop-filter: blur\(17px\)/s)
  assert.doesNotMatch(css, /backdrop-filter:\s*blur\((?:2[0-9]|[3-9][0-9])px\)/)
})

test('the redesigned Home preserves measured compact and dense desktop fit modes', () => {
  assert.match(css, /home-view\.home-fit-compact/)
  assert.match(css, /home-view\.home-fit-dense/)
  assert.match(css, /home-fit-compact \.search-module-heading h2/)
  assert.match(css, /home-fit-dense \.home-layout-grid > \.home-widget\.widget-hero/)
  assert.match(css, /home-view\.home-fit-dense[^}]*min-height:\s*118px/s)
  assert.match(css, /home-fit-compact \.bookmark-launcher-card[^}]*min-height:\s*54px/s)
  assert.match(css, /home-fit-dense \.bookmark-launcher-card[^}]*min-height:\s*46px/s)
  assert.match(css, /home-fit-dense \.search-module[^}]*min-height:\s*122px/s)
})


test('Home environmental widgets sit on one shared canvas without outer hover frames', () => {
  assert.match(css, /#app \.app-shell-home \.home-layout-grid\s*\{[^}]*border:\s*1px solid[^}]*border-radius:/s)
  assert.match(css, /#app \.app-shell-home \.home-layout-grid > \.home-widget :is\([\s\S]*?\.workspace-focus-card\s*\):hover\s*\{[^}]*box-shadow:\s*none/s)
  assert.match(css, /\.search-panel:hover:not\(:focus-within\)/)
  assert.match(css, /home-fit-compact \.home-layout-grid\s*\{[^}]*padding:/s)
  assert.match(css, /home-fit-dense \.home-layout-grid\s*\{[^}]*padding:/s)
})


test('Home shortcut links stay visually flat inside the shared canvas', () => {
  assert.match(css, /\.bookmark-launcher-card\s*\{[^}]*border:\s*0[^}]*background:\s*transparent[^}]*box-shadow:\s*none/s)
  assert.match(css, /\.bookmark-launcher-card:hover,[\s\S]*?\.bookmark-launcher-card:focus-visible\s*\{[^}]*border:\s*0[^}]*box-shadow:\s*none/s)
  assert.match(css, /\.bookmark-launcher-card:focus-visible\s*\{[^}]*outline:/s)
})


const [heroWidget, weatherWidget, workspaceWidget] = await Promise.all([
  readFile(new URL('../src/modules/core/hero/HeroWidget.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/core/weather/WeatherWidget.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/workspace/focus/WorkspaceWidget.vue', import.meta.url), 'utf8'),
])

test('Home environmental modules do not carry standalone glass-card or pointer-following behavior', () => {
  for (const source of [heroWidget, weatherWidget, workspaceWidget]) {
    assert.doesNotMatch(source, /glass-panel/)
    assert.doesNotMatch(source, /pointermove|pointerleave|pointer-aura/)
    assert.doesNotMatch(source, /pointer-surface/)
  }
  assert.match(css, /Home modules are content zones on one canvas, never hover-elevated cards/)
  assert.match(css, /:hover,[\s\S]*?box-shadow:\s*none !important/)
  assert.match(css, /bookmark-launcher-card:hover[\s\S]*?transform:\s*none/)
})

test('Home links use non-geometric hover feedback while retaining keyboard focus rings', () => {
  assert.match(css, /bookmark-launcher-card:hover,[\s\S]*?background:\s*transparent/)
  assert.match(css, /bookmark-launcher-card:focus-visible\s*\{[^}]*outline:/s)
  assert.match(css, /workspace-focus-item:hover\s*\{[^}]*padding-left:\s*0/s)
})
