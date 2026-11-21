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

test('desktop Home stays one-screen while narrow layouts return to natural document flow', () => {
  assert.match(layoutCss, /\.app-shell\.app-shell-home\s*\{[^}]*height:\s*100vh[^}]*height:\s*100dvh[^}]*overflow:\s*hidden/s)
  assert.match(layoutCss, /\.app-shell\.app-shell-home > \.main-content\s*\{[^}]*overflow:\s*hidden/s)
  assert.match(css, /\.home-view\.home-view-spatial\s*\{[^}]*height:\s*100%;[^}]*min-height:\s*0;[^}]*overflow:\s*hidden/s)
  assert.match(css, /@media \(max-width: 900px\)[\s\S]*?\.home-view\.home-view-spatial\s*\{[^}]*height:\s*auto;[^}]*overflow:\s*visible/s)
})

test('the balanced Home composition creates an intentional 8:4 lower row', () => {
  const balanced = layout.slice(layout.indexOf('balanced: {'), layout.indexOf('minimal: {'))
  assert.ok(balanced.indexOf("id: 'hero'") < balanced.indexOf("id: 'weather'"))
  assert.ok(balanced.indexOf("id: 'weather'") < balanced.indexOf("id: 'search'"))
  assert.ok(balanced.indexOf("id: 'search'") < balanced.indexOf("id: 'bookmarks'"))
  assert.ok(balanced.includes("id: 'bookmarks', visible: true, span: 8"))
  assert.ok(balanced.includes("id: 'workspace', visible: true, span: 4"))

})

test('automatic viewport fitting preserves every saved widget span', () => {
  const resolverStart = home.indexOf('function getHomeWidgetSpan(widget: DashboardWidget): WidgetSpan {')
  const resolverEnd = home.indexOf('\n\nfunction finishHomeFitCheck()', resolverStart)
  const resolver = home.slice(resolverStart, resolverEnd)
  assert.ok(resolverStart >= 0 && resolverEnd > resolverStart)
  assert.match(resolver, /return widget\.span/)
  assert.doesNotMatch(resolver, /homeFitLevel|compactHomeSpans/)
})

test('only exact untouched defaults migrate; edited layout order and widths remain intact', () => {
  assert.match(layout, /untouchedBalancedProfiles/)
  assert.match(layout, /item\.id === expected\[0\] && item\.visible === true && Number\(item\.span\) === expected\[1\]/)
  assert.match(layout, /if \(untouchedBalancedDefault\) return cloneLayout\(base\)/)
})

test('the search keeps autofocus, keyboard access and URL/search submission contracts', () => {
  assert.match(search, /alaxee:app-startup-ready/)
  assert.match(search, /alaxee:home-startup-ready/)
  assert.match(search, /aria-label="搜索网页或输入网址"/)
  assert.match(search, /@submit\.prevent="submitSearch"/)
  assert.match(search, /class="search-module"/)
  assert.match(search, /下一站，去哪里？/)
  assert.doesNotMatch(search, /pointermove|pointerleave|pointer-surface/)
})

test('guest and authenticated bookmark states preserve their existing actions', () => {
  assert.match(home, /guestBookmarks: Bookmark\[\]/)
  assert.match(bookmarks, /v-else class="bookmark-launcher-empty"/)
  assert.match(bookmarks, /登录后即可保存自己的常用网站/)
  assert.match(bookmarks, /action: 'add-bookmark'/)
  assert.match(bookmarks, /常用入口/)
})

test('Home uses restrained materials and removes the floating glass canvas', () => {
  assert.ok(main.indexOf("./styles/visual-materials.css") < main.indexOf("./styles/home-redesign.css"))
  assert.match(css, /\.home-layout-grid\s*\{[^}]*background:\s*transparent;[^}]*box-shadow:\s*none;[^}]*backdrop-filter:\s*none/s)
  assert.match(css, /\.home-layout-grid\s*\{[^}]*border:\s*0;[^}]*border-radius:\s*0/s)
  assert.match(css, /\.bookmark-launcher\s*\{[^}]*background:\s*transparent;[^}]*box-shadow:\s*none/s)
  assert.match(css, /\.search-panel\s*\{[^}]*backdrop-filter:\s*blur\(8px\)/s)
  assert.doesNotMatch(css, /home-layout-grid\s*\{[^}]*backdrop-filter:\s*blur/s)
  assert.doesNotMatch(css, /home-scene__orbit|home-scene__spark/)
  assert.doesNotMatch(css, /backdrop-filter:\s*blur\((?:1[1-9]|[2-9][0-9])px\)/)
  assert.match(css, /@media \(max-width: 900px\)/)
  assert.match(css, /@media \(max-width: 600px\)[\s\S]*?bookmark-launcher-grid \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/)
  assert.match(css, /prefers-reduced-motion:\s*reduce/)
})

test('the Home fit modes retain readable content and an overflow safety valve', () => {
  assert.match(css, /home-view\.home-fit-compact/)
  assert.match(css, /home-view\.home-fit-dense/)
  assert.match(css, /home-fit-compact[\s\S]*?search-panel \{ height: 52px/)
  assert.match(css, /home-fit-dense[\s\S]*?search-panel \{ height: 48px/)
  assert.match(css, /home-view\.home-fit-scroll\s*\{[^}]*overflow-y:\s*auto/)
  assert.match(home, /homeFitScrollFallback/)
})

test('Home content zones and bookmark links do not elevate into separate hover cards', () => {
  assert.match(css, /\.home-layout-grid > \.home-widget,\s*#app \.app-shell-home \.home-layout-grid > \.home-widget:hover[\s\S]*?transform:\s*none/)
  assert.match(css, /\.bookmark-launcher-card:hover,[\s\S]*?\.bookmark-launcher-card:focus-visible\s*\{[^}]*box-shadow:\s*none;[^}]*transform:\s*none/s)
  assert.match(css, /\.bookmark-launcher-card:focus-visible\s*\{[^}]*outline:/s)
  assert.match(css, /\.workspace-focus-item:hover\s*\{[^}]*padding-left:\s*0/s)
})

const [heroWidget, weatherWidget, workspaceWidget] = await Promise.all([
  readFile(new URL('../src/modules/core/hero/HeroWidget.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/core/weather/WeatherWidget.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/workspace/focus/WorkspaceWidget.vue', import.meta.url), 'utf8'),
])

test('Home environment widgets do not carry independent glass panels or pointer-following behavior', () => {
  for (const source of [heroWidget, weatherWidget, workspaceWidget]) {
    assert.doesNotMatch(source, /glass-panel/)
    assert.doesNotMatch(source, /pointermove|pointerleave|pointer-aura/)
    assert.doesNotMatch(source, /pointer-surface/)
  }
})
