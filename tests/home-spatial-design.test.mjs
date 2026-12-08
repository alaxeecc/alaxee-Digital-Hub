import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [home, css, layout, search, bookmarks, workspace] = await Promise.all([
  readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/home-redesign.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/lib/layout.ts', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/core/search/SearchWidget.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/workspace/bookmarks/BookmarksWidget.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/workspace/focus/WorkspaceWidget.vue', import.meta.url), 'utf8'),
])
const layoutCss = await readFile(new URL('../src/styles/layout-system.css', import.meta.url), 'utf8')

// home-redesign.css 现在整个文件都是 Spatial Life 层（首行即注释头），
// lastIndexOf 会返回 0，slice(0) 恰好等于全文——语义正确，无需切片。
const spatial = css

test('the Spatial Life stylesheet keeps its introductory text inside a valid CSS comment', () => {
  assert.match(css, /^\/\* ALAXEE — Spatial Life Home environment\.[\s\S]*?\*\/\s*#app \.app-shell-home\s*\{/)
})

test('Home composes a decorative spatial environment around the existing widget host', () => {
  assert.match(home, /class="home-view home-view-spatial"/)
  assert.match(home, /:data-home-template="layout\.template"/)
  assert.match(home, /<div class="home-scene" aria-hidden="true">/)
  assert.match(home, /home-scene__orbit--wide/)
  assert.match(home, /v-for="widget in visibleWidgets"/)
  assert.match(home, /getDashboardWidgetDefinition\(widget\.id\)/)
  assert.match(home, /getDashboardWidgetProps\(widget\.id\)/)
})

test('the spatial composition does not replace saved widget order or span preferences', () => {
  assert.match(layout, /widgets: \[/)
  const balanced = layout.slice(layout.indexOf('balanced: {'), layout.indexOf('minimal: {'))
  assert.ok(balanced.indexOf("id: 'hero'") < balanced.indexOf("id: 'search'"))
  assert.ok(balanced.indexOf("id: 'search'") < balanced.indexOf("id: 'bookmarks'"))
  assert.match(balanced, /id: 'bookmarks', visible: true, span: 12/)
  assert.match(home, /:style="\{ gridColumn: `span \$\{getHomeWidgetSpan\(widget\)\}` \}"/)
  assert.doesNotMatch(spatial, /grid-template-areas\s*:/)
  assert.match(spatial, /grid-auto-flow: row;/)
  assert.doesNotMatch(spatial, /grid-auto-flow:\s*row dense/)
  assert.match(spatial, /grid-column: span 12 !important/)
})

test('search keeps its existing submit, engine selection and startup focus contracts', () => {
  assert.match(search, /alaxee:app-startup-ready/)
  assert.match(search, /alaxee:home-startup-ready/)
  assert.match(search, /@submit\.prevent="submitSearch"/)
  assert.match(search, /@change="onProviderChange"/)
  assert.match(search, /aria-label="搜索网页或输入网址"/)
})

test('saved websites are a unified searchable launchpad, not split personal-service directories', () => {
  assert.match(bookmarks, /class="bookmark-launcher"/)
  assert.match(bookmarks, /常用网站/)
  assert.match(bookmarks, /搜索你保存的网站/)
  assert.match(bookmarks, /activeCategory/)
  assert.match(bookmarks, /action: 'add-bookmark'/)
  assert.doesNotMatch(bookmarks, /personal-service-card|personal-services-block/)
  assert.match(home, /rankBookmarks\(bookmarks\.value, workspacePreferences\.value\)/)
  assert.doesNotMatch(home, /isPrivatePersonalServiceBookmark|personalServices/)
  assert.match(spatial, /\.bookmark-launcher-grid \{/)
  assert.match(spatial, /\.bookmark-launcher-card \{/)
  assert.match(spatial, /\.bookmark-launcher-search \{/)
  assert.match(workspace, /class="workspace-focus-item/)
})

test('desktop Home expands with long bookmark collections instead of clipping the page', () => {
  // 该规则位于 layout-system.css（基础布局层），不在 home-redesign.css 内，
  // 因此对合并后的样式整体断言。
  assert.match(css + layoutCss, /@media \(min-width: 901px\)\s*\{[\s\S]*?#app \.app-shell\.app-shell-home\s*\{[^}]*height:\s*auto[^}]*min-height:\s*100dvh[^}]*overflow:\s*visible/s)
  assert.match(css + layoutCss, /#app \.app-shell\.app-shell-home > \.main-content\s*\{[^}]*overflow:\s*visible/s)
})

test('the spatial effects adapt to compact screens and respect reduced motion', () => {
  assert.match(spatial, /@media \(max-width: 900px\)/)
  assert.match(spatial, /@media \(max-width: 600px\)/)
  assert.match(spatial, /prefers-reduced-motion:\s*reduce/)
  assert.match(spatial, /home-fit-compact/)
  assert.match(spatial, /home-fit-dense/)
})

test('decorative scene layers cannot intercept pointer or keyboard interaction', () => {
  assert.match(spatial, /\.home-scene \{[^}]*pointer-events: none/s)
  assert.match(spatial, /\.home-scene__orbit \{[^}]*pointer-events: none/s)
  assert.match(spatial, /:focus-visible/)
})
