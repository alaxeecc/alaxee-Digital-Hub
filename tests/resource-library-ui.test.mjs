import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const app = await readFile(new URL('../src/App.vue', import.meta.url), 'utf8')
const palette = await readFile(new URL('../src/components/CommandPalette.vue', import.meta.url), 'utf8')
const workspace = await readFile(new URL('../src/pages/WorkspacePage.vue', import.meta.url), 'utf8')
const drawer = await readFile(new URL('../src/components/ResourceLibraryDrawer.vue', import.meta.url), 'utf8')
const importer = await readFile(new URL('../src/components/BookmarkJsonImport.vue', import.meta.url), 'utf8')

test('resource library is reachable from the main navigation and mounted globally', () => {
  assert.match(app, /class="nav-link nav-action"[^>]*@click="openResourceLibrary"/)
  assert.match(app, /<ResourceLibraryDrawer\s*\/>/)
})

test('resource library can also be opened from the command palette', () => {
  assert.match(palette, /打开资源书签库/)
  assert.match(palette, /alaxee:open-resource-library/)
})

test('workspace imports a private JSON bookmark file instead of shipping personal service addresses', () => {
  assert.match(workspace, /<BookmarkJsonImport :existing-bookmarks="bookmarks" @imported="loadWorkspace"\s*\/>/)
  assert.doesNotMatch(workspace, /PersonalShortcutsImport/)
})

test('public resource catalog is browseable without login, but adding requires the current user', () => {
  assert.match(drawer, /PUBLIC_RESOURCES/)
  assert.match(drawer, /if \(!userId\)/)
  assert.match(drawer, /is_public:\s*false/)
  assert.match(drawer, /normalizeBookmarkImportUrl/)
})

test('private JSON import provides file size limit, preview, duplicate skip and explicit confirmation', () => {
  assert.match(importer, /MAX_BOOKMARK_IMPORT_FILE_SIZE/)
  assert.match(importer, /重复项已自动跳过/)
  assert.match(importer, /导入选中的/)
  assert.match(importer, /buildPrivateBookmarkRows/)
})
