import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const app = await readFile(new URL('../src/App.vue', import.meta.url), 'utf8')
const palette = await readFile(new URL('../src/components/CommandPalette.vue', import.meta.url), 'utf8')
const workspace = await readFile(new URL('../src/pages/WorkspacePage.vue', import.meta.url), 'utf8')
const importer = await readFile(new URL('../src/components/BookmarkJsonImport.vue', import.meta.url), 'utf8')

test('global overlays load on demand and are retained after their first activation', () => {
  for (const name of ['CommandPalette', 'QuickActionModal']) {
    assert.match(app, new RegExp(`import\\('\\.\\/components\\/${name}\\.vue'\\)`))
  }
  assert.doesNotMatch(app, /import (?:CommandPalette|QuickActionModal|ResourceLibraryDrawer) from/)
  assert.match(app, /<component v-if="commandPaletteComponent"/)
  assert.match(app, /<component v-if="quickActionModalComponent"/)
  assert.match(app, /window\.addEventListener\('alaxee:quick-action', onQuickActionRequested\)/)
})

test('the generic public resource catalogue is not advertised in primary navigation or command search', () => {
  assert.doesNotMatch(app, /资源库|openResourceLibrary|ResourceLibraryDrawer/)
  assert.doesNotMatch(palette, /打开资源书签库|resource-library|open-resource-library/)
})

test('workspace imports a private JSON bookmark file instead of shipping personal service addresses', () => {
  assert.match(workspace, /<BookmarkJsonImport :existing-bookmarks="bookmarks" @imported="loadWorkspace"\s*\/>/)
  assert.doesNotMatch(workspace, /PersonalShortcutsImport/)
})

test('private JSON import provides file size limit, preview, duplicate skip and explicit confirmation', () => {
  assert.match(importer, /MAX_BOOKMARK_IMPORT_FILE_SIZE/)
  assert.match(importer, /重复项已自动跳过/)
  assert.match(importer, /导入选中的/)
  assert.match(importer, /buildPrivateBookmarkRows/)
})
