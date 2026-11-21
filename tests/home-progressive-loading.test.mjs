import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [home, app, bookmarks, workspace] = await Promise.all([
  readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/App.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/workspace/bookmarks/BookmarksWidget.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/modules/workspace/focus/WorkspaceWidget.vue', import.meta.url), 'utf8'),
])

test('Home starts independent content requests in parallel with the settings read', () => {
  const loaderStart = home.indexOf('async function loadPersonalSettings')
  const settingsRead = home.indexOf('await loadUserSettings(currentUserId)', loaderStart)
  const collectionStarts = [
    home.indexOf('void loadBookmarksForUser(currentUserId, sequence, true)', loaderStart),
    home.indexOf('void loadTodosForUser(currentUserId, sequence, true)', loaderStart),
    home.indexOf('void loadNotesForUser(currentUserId, sequence, true)', loaderStart),
  ]

  assert.ok(loaderStart >= 0)
  assert.ok(settingsRead > loaderStart)
  assert.ok(collectionStarts.every((position) => position > loaderStart && position < settingsRead))
  assert.equal((home.match(/void loadBookmarksForUser\(currentUserId, sequence, true\)/g) || []).length, 1)
  assert.equal((home.match(/void loadTodosForUser\(currentUserId, sequence, true\)/g) || []).length, 1)
  assert.equal((home.match(/void loadNotesForUser\(currentUserId, sequence, true\)/g) || []).length, 1)
  assert.doesNotMatch(home, /Promise\.all\(\[\s*bookmarkResult,\s*settingsResult,\s*todoResult,\s*noteResult/)
})

test('late private collection responses cannot overwrite a newer account or refresh', () => {
  assert.match(home, /sequence === homeRequestSequence/)
  assert.match(home, /user\.value\?\.id === userId/)
  assert.match(home, /requestSequence !== bookmarksRequestSequence/)
  assert.match(home, /requestSequence !== todosRequestSequence/)
  assert.match(home, /requestSequence !== notesRequestSequence/)
  assert.match(home, /homeRequestSequence \+= 1[\s\S]*bookmarksRequestSequence \+= 1[\s\S]*todosRequestSequence \+= 1[\s\S]*notesRequestSequence \+= 1/)
})

test('each Home collection has an independent loading placeholder', () => {
  assert.match(bookmarks, /isLoading\?: boolean/)
  assert.match(bookmarks, /shortcut-card-skeleton/)
  assert.match(workspace, /isTodosLoading\?: boolean/)
  assert.match(workspace, /isNotesLoading\?: boolean/)
  assert.match(workspace, /workspace-focus-skeleton-item/)
})

test('private wallpaper and avatar media do not gate the Home startup barrier', () => {
  assert.match(app, /void \(async \(\) => \{[\s\S]*getCachedStorageSignedUrl\('wallpapers'/)
  assert.match(app, /getCachedStorageSignedUrl\('avatars'[\s\S]*?\.then\(\(url\)/)
  assert.match(app, /await latestAppearanceLoad/)
  assert.doesNotMatch(app, /await Promise\.allSettled\(\[latestAppearanceLoad, accountProfileLoad\]\)/)
  assert.doesNotMatch(app, /accountProfileLoad/)
})
