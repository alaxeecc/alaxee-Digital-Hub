import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createWorkspacePreferences,
  normalizeWorkspacePreferences,
  readWorkspacePreferences,
  writeWorkspacePreferences,
  toggleFavoriteBookmark,
  recordRecentBookmark,
  pruneWorkspacePreferences,
  rankBookmarks,
  selectFocusTodos,
  formatDueDate,
  RECENT_BOOKMARK_LIMIT,
} from '../src/lib/workspace-preferences.ts'

test('workspace preferences tolerate missing and malformed data', () => {
  assert.deepEqual(createWorkspacePreferences(), {
    version: 1,
    favoriteBookmarkIds: [],
    recentBookmarks: [],
  })
  const normalized = normalizeWorkspacePreferences({
    favoriteBookmarkIds: ['a', 'a', '', 1, 'b'],
    recentBookmarks: [
      { id: 'x', visitedAt: 'invalid-date' },
      { id: 'x', visitedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'y', visitedAt: '2026-01-02T00:00:00.000Z' },
    ],
  })
  assert.deepEqual(normalized.favoriteBookmarkIds, ['a', 'b'])
  assert.equal(normalized.recentBookmarks.length, 2)
  assert.equal(normalized.recentBookmarks.find((item) => item.id === 'x').visitedAt, new Date(0).toISOString())
})

test('normalization keeps the newest entries when stored history exceeds its limit', () => {
  const recentBookmarks = Array.from({ length: RECENT_BOOKMARK_LIMIT + 4 }, (_, index) => ({
    id: `bookmark-${index}`,
    visitedAt: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
  }))
  const normalized = normalizeWorkspacePreferences({ recentBookmarks })
  assert.equal(normalized.recentBookmarks.length, RECENT_BOOKMARK_LIMIT)
  assert.equal(normalized.recentBookmarks[0].id, `bookmark-${RECENT_BOOKMARK_LIMIT + 3}`)
  assert.equal(normalized.recentBookmarks.at(-1).id, 'bookmark-4')
})

test('workspace metadata is stored alongside layouts without changing layout profiles', () => {
  const layout = {
    version: 2,
    activeTemplate: 'minimal',
    layouts: { balanced: { template: 'balanced' }, minimal: { template: 'minimal' }, dashboard: { template: 'dashboard' } },
  }
  const preferences = toggleFavoriteBookmark(createWorkspacePreferences(), 'bookmark-1')
  const saved = writeWorkspacePreferences(layout, preferences)
  assert.equal(saved.activeTemplate, 'minimal')
  assert.deepEqual(saved.layouts, layout.layouts)
  assert.deepEqual(readWorkspacePreferences(saved).favoriteBookmarkIds, ['bookmark-1'])
})

test('favorite toggle is idempotently reversible', () => {
  let preferences = toggleFavoriteBookmark(createWorkspacePreferences(), 'bookmark-1')
  assert.deepEqual(preferences.favoriteBookmarkIds, ['bookmark-1'])
  preferences = toggleFavoriteBookmark(preferences, 'bookmark-1')
  assert.deepEqual(preferences.favoriteBookmarkIds, [])
})

test('recent bookmarks move to the front, deduplicate, and stay bounded', () => {
  let preferences = createWorkspacePreferences()
  for (let index = 0; index < RECENT_BOOKMARK_LIMIT + 3; index += 1) {
    preferences = recordRecentBookmark(preferences, `bookmark-${index}`, new Date(2026, 0, index + 1))
  }
  preferences = recordRecentBookmark(preferences, 'bookmark-3', '2026-10-31T10:00:00.000Z')
  assert.equal(preferences.recentBookmarks.length, RECENT_BOOKMARK_LIMIT)
  assert.equal(preferences.recentBookmarks[0].id, 'bookmark-3')
  assert.equal(preferences.recentBookmarks.filter((item) => item.id === 'bookmark-3').length, 1)
})

test('deleting a bookmark prunes stale favorite and recent references', () => {
  let preferences = toggleFavoriteBookmark(createWorkspacePreferences(), 'keep')
  preferences = toggleFavoriteBookmark(preferences, 'remove')
  preferences = recordRecentBookmark(preferences, 'remove', '2026-10-30T00:00:00.000Z')
  preferences = recordRecentBookmark(preferences, 'keep', '2026-10-31T00:00:00.000Z')
  const cleaned = pruneWorkspacePreferences(preferences, ['keep'])
  assert.deepEqual(cleaned.favoriteBookmarkIds, ['keep'])
  assert.deepEqual(cleaned.recentBookmarks.map((item) => item.id), ['keep'])
})

test('bookmark ranking prioritizes favorites, then most recently visited, then saved order', () => {
  let preferences = toggleFavoriteBookmark(createWorkspacePreferences(), 'b')
  preferences = recordRecentBookmark(preferences, 'c', '2026-10-31T10:00:00.000Z')
  preferences = recordRecentBookmark(preferences, 'a', '2026-10-31T09:00:00.000Z')
  const result = rankBookmarks([{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], preferences)
  assert.deepEqual(result.map((item) => item.id), ['b', 'c', 'a', 'd'])
})

test('focus tasks exclude completed items and order by priority then due date', () => {
  const result = selectFocusTodos([
    { id: 'later-high', title: 'Later', is_completed: false, priority: 'high', due_at: '2026-11-04T00:00:00Z' },
    { id: 'normal', title: 'Normal', is_completed: false, priority: 'normal', due_at: '2026-10-31T00:00:00Z' },
    { id: 'urgent-high', title: 'Urgent', is_completed: false, priority: 'high', due_at: '2026-10-31T00:00:00Z' },
    { id: 'done', title: 'Done', is_completed: true, priority: 'high', due_at: '2026-10-30T00:00:00Z' },
  ], 3)
  assert.deepEqual(result.map((item) => item.id), ['urgent-high', 'later-high', 'normal'])
})

test('focus task selection does not mutate source data and respects the default limit', () => {
  const todos = Array.from({ length: 5 }, (_, index) => ({
    id: `task-${index}`,
    title: `任务 ${index}`,
    is_completed: false,
    priority: 'normal',
    due_at: `2026-11-${String(index + 1).padStart(2, '0')}T00:00:00Z`,
  }))
  const originalOrder = todos.map((todo) => todo.id)
  const result = selectFocusTodos(todos)
  assert.equal(result.length, 3)
  assert.deepEqual(todos.map((todo) => todo.id), originalOrder)
  assert.deepEqual(result.map((todo) => todo.id), ['task-0', 'task-1', 'task-2'])
})

test('due date labels distinguish overdue, today, tomorrow, and future dates', () => {
  const now = new Date('2026-10-31T12:00:00')
  assert.equal(formatDueDate('2026-10-30T09:00:00', now), '逾期 1 天')
  assert.equal(formatDueDate('2026-10-31T19:00:00', now), '今天到期')
  assert.equal(formatDueDate('2026-11-01T09:00:00', now), '明天到期')
  assert.equal(formatDueDate(null, now), '未设期限')
})
