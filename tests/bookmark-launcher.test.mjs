import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [home, widget, workspace, app, palette, layout, workspaceCss] = await Promise.all([
  readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/workspace/bookmarks/BookmarksWidget.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/WorkspacePage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/App.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/CommandPalette.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/lib/layout.ts', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/workspace-redesign.css', import.meta.url), 'utf8'),
])

test('Home uses the complete account bookmark collection and ranks favorites/recent visits', () => {
  assert.match(home, /rankBookmarks\(bookmarks\.value, workspacePreferences\.value\)/)
  assert.doesNotMatch(home, /isPrivatePersonalServiceBookmark|personalServices/)
})

test('website launcher supports search, categories, direct add and workspace management', () => {
  assert.match(widget, /常用网站/)
  assert.match(widget, /type="search"/)
  assert.match(widget, /bookmark-launcher-categories/)
  assert.match(widget, /action: 'add-bookmark'/)
  assert.match(widget, /to="\/workspace"/)
  assert.match(widget, /@click="emit\('visit', item\.id\)"/)
  assert.match(widget, /const homePreviewLimit = 4/)
  assert.match(widget, /previewItems = computed\(\(\) => filteredItems\.value\.slice\(0, homePreviewLimit\)\)/)
  assert.match(widget, /v-for="item in previewItems"/)
  assert.match(widget, /to="\/workspace" class="bookmark-launcher-all"/)
})

test('website launcher no longer splits a legacy category into a second directory', () => {
  assert.doesNotMatch(widget, /personal-services-block|personal-service-card/)
  assert.match(widget, /item\.category\.trim\(\) \|\| '未分类'/)
})


test('Home starts website, task and note reads in parallel with account settings', () => {
  const loader = home.slice(home.indexOf('async function loadPersonalSettings'), home.indexOf('async function refreshWorkspaceContent'))
  const settingsRead = loader.indexOf('await loadUserSettings(currentUserId)')
  assert.ok(settingsRead > 0)
  for (const request of ['loadBookmarksForUser', 'loadTodosForUser', 'loadNotesForUser']) {
    const requestStart = loader.indexOf(`void ${request}(`)
    assert.ok(requestStart >= 0 && requestStart < settingsRead, `${request} should start before settings resolve`)
  }
})

test('default Home layout keeps Search above the full-width website launcher', () => {
  const balanced = layout.slice(layout.indexOf('balanced: {'), layout.indexOf('minimal: {'))
  assert.ok(balanced.indexOf("id: 'search'") < balanced.indexOf("id: 'bookmarks'"))
  assert.match(balanced, /id: 'bookmarks', visible: true, span: 12/)
})

test('Workspace site manager comes before metrics and does not trap its list in nested scrolling', () => {
  assert.ok(workspace.indexOf('workspace-content-grid') < workspace.indexOf('workspace-overview-section'))
  assert.match(workspaceCss, /\.workspace-view-spatial \.bookmark-managed-list\s*\{[^}]*max-height:\s*none[^}]*overflow:\s*visible/s)
})

test('the unused public resource directory is no longer loaded or advertised', () => {
  assert.doesNotMatch(app, /ResourceLibraryDrawer|resource-library|资源库/)
  assert.doesNotMatch(palette, /resource-library|资源书签库/)
})
