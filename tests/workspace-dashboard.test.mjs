import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createWorkspaceDashboardLayout,
  normalizeWorkspaceDashboardLayout,
  cloneWorkspaceDashboardLayout,
  moveWorkspaceDashboardWidget,
  readWorkspaceDashboard,
  writeWorkspaceDashboard,
} from '../src/lib/workspace-dashboard.ts'

test('Workspace dashboard defaults to four visible summary widgets plus a hidden Cloudflare analytics card', () => {
  const layout = createWorkspaceDashboardLayout()
  assert.deepEqual(layout.widgets, [
    { id: 'bookmarks', visible: true, span: 3 },
    { id: 'pending-todos', visible: true, span: 3 },
    { id: 'completed-todos', visible: true, span: 3 },
    { id: 'notes', visible: true, span: 3 },
    { id: 'cloudflare-analytics', visible: false, span: 6 },
  ])
})

test('Workspace dashboard normalization repairs malformed settings and keeps unknown IDs inert', () => {
  const normalized = normalizeWorkspaceDashboardLayout({
    widgets: [
      { id: 'notes', visible: false, span: 6 },
      { id: 'notes', visible: true, span: 12 },
      { id: 'future-widget', visible: true, span: 9 },
      { id: '', visible: true, span: 3 },
      null,
    ],
  })

  assert.deepEqual(normalized.widgets, [
    { id: 'notes', visible: false, span: 6 },
    { id: 'future-widget', visible: true, span: 12 },
    { id: 'bookmarks', visible: true, span: 3 },
    { id: 'pending-todos', visible: true, span: 3 },
    { id: 'completed-todos', visible: true, span: 3 },
    { id: 'cloudflare-analytics', visible: false, span: 6 },
  ])
})

test('moving overview widgets changes only order and does not mutate the source', () => {
  const original = createWorkspaceDashboardLayout()
  const moved = moveWorkspaceDashboardWidget(original, 'notes', -1)
  assert.deepEqual(moved.widgets.map((widget) => widget.id), [
    'bookmarks', 'pending-todos', 'notes', 'completed-todos', 'cloudflare-analytics',
  ])
  assert.deepEqual(original.widgets.map((widget) => widget.id), [
    'bookmarks', 'pending-todos', 'completed-todos', 'notes', 'cloudflare-analytics',
  ])
  assert.deepEqual(cloneWorkspaceDashboardLayout(moved), moved)
})

test('Workspace dashboard namespace round-trips without overwriting Home or favorite preferences', () => {
  const homeLayouts = {
    version: 2,
    activeTemplate: 'minimal',
    layouts: {
      balanced: { template: 'balanced', widgets: [{ id: 'hero', span: 8 }] },
      minimal: { template: 'minimal', widgets: [{ id: 'search', span: 12 }] },
      dashboard: { template: 'dashboard', widgets: [{ id: 'weather', span: 6 }] },
    },
  }
  const workspace = {
    version: 1,
    favoriteBookmarkIds: ['bookmark-1'],
    recentBookmarks: [{ id: 'bookmark-2', visitedAt: '2026-10-31T10:00:00.000Z' }],
  }
  const settings = { ...homeLayouts, workspace }
  const changed = createWorkspaceDashboardLayout()
  changed.widgets[0] = { id: 'bookmarks', visible: false, span: 6 }

  const saved = writeWorkspaceDashboard(settings, changed)
  assert.deepEqual(saved.layouts, homeLayouts.layouts)
  assert.deepEqual(saved.workspace, workspace)
  assert.deepEqual(readWorkspaceDashboard(saved), changed)
})

test('missing dashboard namespace returns defaults without mutating stored settings', () => {
  const stored = { version: 2, activeTemplate: 'balanced', workspace: { favoriteBookmarkIds: ['a'] } }
  assert.deepEqual(readWorkspaceDashboard(stored), createWorkspaceDashboardLayout())
  assert.deepEqual(stored.workspace, { favoriteBookmarkIds: ['a'] })
})
