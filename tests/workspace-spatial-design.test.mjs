import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [page, css, entry] = await Promise.all([
  readFile(new URL('../src/pages/WorkspacePage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/workspace-redesign.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/main.ts', import.meta.url), 'utf8'),
])

test('the authenticated Workspace has its own Spatial Life composition', () => {
  assert.match(page, /class="workspace-view workspace-view-spatial"/)
  assert.match(page, /workspace-page-heading/)
  assert.match(page, /workspace-metric-rail/)
  assert.match(page, /workspace-content-grid/)
  assert.ok(page.indexOf('workspace-overview-section') < page.indexOf('workspace-content-grid'))
  assert.match(page, /workspace-library/)
  assert.match(page, /workspace-tasks/)
  assert.match(page, /workspace-notes/)
  assert.match(entry, /home-redesign\.css'[\s\S]*workspace-redesign\.css'/)
})

test('saved overview spans use a matching twelve-track grid', () => {
  assert.match(page, /gridColumn: `span \$\{widget\.span\}`/)
  assert.match(css, /\.workspace-view-spatial \.workspace-overview\s*\{[^}]*grid-template-columns:\s*repeat\(12,\s*minmax\(0,\s*1fr\)\)/s)
  assert.match(css, /\.workspace-view-spatial \.workspace-metric\s*\{[^}]*min-width:\s*0/s)
  assert.match(css, /\.workspace-view-spatial \.bookmark-managed-list\s*\{[^}]*max-height:\s*none[^}]*overflow:\s*visible/s)
})

test('narrow screens keep metric values readable and stack work areas', () => {
  assert.match(css, /@media \(max-width: 760px\)/)
  assert.match(css, /workspace-overview \.workspace-metric[^}]*grid-column:\s*span 6 !important/s)
  assert.match(css, /workspace-stat-cloudflare-analytics[^}]*grid-column:\s*span 12 !important/s)
  assert.match(css, /workspace-content-grid > \.workspace-surface[^}]*grid-column:\s*1 \/ -1/s)
})


test('the website manager renders independently while secondary data is loading', () => {
  assert.match(page, /const bookmarksLoading = ref\(true\)/)
  assert.match(page, /const todosLoading = ref\(true\)/)
  assert.match(page, /const notesLoading = ref\(true\)/)
  assert.doesNotMatch(page, /v-if="!busy" class="workspace-grid/)
  assert.match(page, /v-else-if="bookmarksLoading"/)
  assert.match(page, /v-else-if="todosLoading"/)
  assert.match(page, /v-else-if="notesLoading"/)
})


test('switching Workspace accounts clears the previous account records before fetching', () => {
  assert.match(page, /let workspaceDataUserId: string \| null = null/)
  assert.match(page, /if \(workspaceDataUserId !== currentUserId\) \{[\s\S]*bookmarks\.value = \[\][\s\S]*todos\.value = \[\][\s\S]*notes\.value = \[\]/)
})

test('bookmark editor copy describes unified categories rather than the removed personal-services area', () => {
  assert.match(page, /分类用于筛选网站/)
  assert.doesNotMatch(page, /主页“个人服务”区单独显示/)
})

test('initial Workspace add actions do not wait for secondary collection reads', () => {
  const mount = page.slice(page.indexOf('onMounted('), page.indexOf('onUnmounted('))
  assert.match(mount, /const initialLoad = loadWorkspace\(\)/)
  assert.match(mount, /if \(action === 'open-todo' \|\| action === 'open-note'\)/)
  assert.match(mount, /void initialLoad\.then\(\(\) => handleRouteAction\(\)\)/)
  assert.match(mount, /else if \(action\) \{\s*void handleRouteAction\(\)/)
  assert.doesNotMatch(mount, /await loadWorkspace\(\)/)
})

test('todo and note collections use the page flow instead of nested vertical scroll panes', () => {
  assert.match(css, /\.workspace-tasks \.managed-list\s*\{[^}]*max-height:\s*none[^}]*overflow:\s*visible/s)
  assert.match(css, /\.workspace-notes \.notes-list\s*\{[^}]*max-height:\s*none[^}]*overflow:\s*visible/s)
  assert.match(css, /overflow-wrap:\s*anywhere/)
})


test('Workspace uses an open page canvas instead of a floating glass panel', () => {
  assert.match(page, /class="workspace-environment"/)
  assert.ok(page.indexOf('workspace-overview-section') < page.indexOf('workspace-content-grid'))
  const openCanvas = css.slice(css.lastIndexOf('.workspace-view-spatial .workspace-environment'))
  assert.match(openCanvas, /border:\\s*0/)
  assert.match(openCanvas, /border-radius:\\s*0/)
  assert.match(openCanvas, /background:\\s*transparent/)
  assert.match(openCanvas, /box-shadow:\\s*none/)
  assert.match(openCanvas, /backdrop-filter:\\s*none/)
  assert.match(css, /\\.workspace-content-grid > \\.workspace-library\\s*\\{[^}]*grid-column:\\s*1 \\/ span 8[^}]*grid-row:\\s*1 \\/ span 2/s)
  assert.match(css, /\\.workspace-content-grid > \\.workspace-tasks\\s*\\{[^}]*grid-column:\\s*9 \\/ span 4/s)
  assert.match(css, /\\.workspace-content-grid > \\.workspace-notes\\s*\\{[^}]*grid-column:\\s*9 \\/ span 4/s)
})

test('authenticated Workspace keeps natural document scrolling and does not clip its content', () => {
  assert.match(css, /body:has\\(\\.workspace-view-spatial\\)\\s*\\{[^}]*overflow-y:\\s*auto/s)
  assert.match(css, /#app:has\\(\\.workspace-view-spatial\\) \\.main-content\\s*\\{[^}]*flex:\\s*1 0 auto[^}]*overflow:\\s*visible/s)
  assert.match(css, /\\.workspace-view-spatial \\.workspace-content-grid\\s*\\{[^}]*overflow:\\s*visible/s)
  assert.match(css, /\\.workspace-view-spatial \\.workspace-environment\\s*\\{[^}]*overflow:\\s*visible/s)
})
test('Workspace sections and data rows no longer regain individual hover-card frames', () => {
  assert.match(css, /\.workspace-content-grid > \.workspace-surface:hover\s*\{[^}]*box-shadow:\s*none/s)
  assert.match(css, /\.bookmark-managed-item:hover\s*\{[^}]*box-shadow:\s*none/s)
  assert.match(css, /\.workspace-tasks \.todo-row:hover\s*\{[^}]*box-shadow:\s*none/s)
  assert.match(css, /\.workspace-notes \.note-item:hover\s*\{[^}]*box-shadow:\s*none/s)
})
