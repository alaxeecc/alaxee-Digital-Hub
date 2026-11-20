import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createUserSettingsRowWriter } from '../src/lib/user-settings-layout-write.ts'

const [adapter, app, home, workspace, settings] = await Promise.all([
  readFile(new URL('../src/lib/user-settings.ts', import.meta.url), 'utf8'),
  readFile(new URL('../src/App.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/WorkspacePage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/SettingsPage.vue', import.meta.url), 'utf8'),
])

function createStore(initial) {
  let row = structuredClone(initial)
  const writes = []
  return {
    writes,
    get row() { return structuredClone(row) },
    async read(userId) {
      assert.equal(userId, 'user-1')
      return structuredClone(row)
    },
    async compareAndSet(input) {
      writes.push(structuredClone(input))
      if (row.updated_at !== input.expectedUpdatedAt) return false
      row = { layout: structuredClone(input.layout), updated_at: input.nextUpdatedAt }
      return true
    },
    replace(next) { row = structuredClone(next) },
  }
}

test('a successful write advances the revision and keeps unrelated JSONB namespaces', async () => {
  const store = createStore({
    layout: { layouts: { balanced: ['search'] }, workspace: { favoriteBookmarkIds: ['a'] }, visual: { preset: 'abyss' } },
    updated_at: '2026-11-20T10:00:00.500Z',
  })
  const update = createUserSettingsRowWriter(store, { now: () => Date.parse('2026-11-20T10:00:00.000Z') })
  const result = await update('user-1', (current) => ({
    ...(current && typeof current === 'object' ? current : {}),
    layouts: { balanced: ['hero'] },
  }))
  assert.deepEqual(result.layout, {
    layouts: { balanced: ['hero'] },
    workspace: { favoriteBookmarkIds: ['a'] },
    visual: { preset: 'abyss' },
  })
  assert.equal(result.updatedAt, '2026-11-20T10:00:00.501Z')
  assert.equal(store.row.updated_at, result.updatedAt)
  assert.equal(store.writes.length, 1)
})

test('a compare-and-set conflict reapplies the transform to the newest row', async () => {
  const store = createStore({
    layout: { workspace: { favoriteBookmarkIds: ['a'] }, visual: { preset: 'abyss' } },
    updated_at: '2026-11-20T10:00:00.000Z',
  })
  const compareAndSet = store.compareAndSet.bind(store)
  let first = true
  store.compareAndSet = async (input) => {
    if (first) {
      first = false
      store.writes.push(structuredClone(input))
      store.replace({
        layout: { workspace: { favoriteBookmarkIds: ['a', 'b'] }, visual: { preset: 'moonlit' } },
        updated_at: '2026-11-20T10:00:01.000Z',
      })
      return false
    }
    return compareAndSet(input)
  }
  const update = createUserSettingsRowWriter(store, { now: () => Date.parse('2026-11-20T10:00:02.000Z') })
  const result = await update('user-1', (current) => ({
    ...(current && typeof current === 'object' ? current : {}),
    workspace: { favoriteBookmarkIds: ['a', 'b'], recentBookmarks: [{ id: 'site', visitedAt: '2026-11-20T10:00:02.000Z' }] },
  }))
  assert.equal(store.writes.length, 2)
  assert.deepEqual(result.layout.workspace, {
    favoriteBookmarkIds: ['a', 'b'],
    recentBookmarks: [{ id: 'site', visitedAt: '2026-11-20T10:00:02.000Z' }],
  })
  assert.deepEqual(result.layout.visual, { preset: 'moonlit' })
  assert.equal(store.row.updated_at, result.updatedAt)
})

test('the writer stops on repeated conflicts instead of replacing a newer revision', async () => {
  const store = createStore({ layout: { visual: { preset: 'abyss' } }, updated_at: '2026-11-20T10:00:00.000Z' })
  store.compareAndSet = async (input) => { store.writes.push(input); return false }
  const update = createUserSettingsRowWriter(store, { now: () => Date.parse('2026-11-20T10:00:02.000Z'), maxAttempts: 2 })
  await assert.rejects(update('user-1', (current) => current), /为保护数据，本次没有覆盖较新的设置/)
  assert.equal(store.writes.length, 2)
})

test('missing rows and invalid revision timestamps fail closed', async () => {
  const missing = createUserSettingsRowWriter({ read: async () => null, compareAndSet: async () => true })
  await assert.rejects(missing('user-1', (current) => current), /无法读取当前账户设置/)
  const invalid = createUserSettingsRowWriter({
    read: async () => ({ layout: {}, updated_at: 'not-a-date' }),
    compareAndSet: async () => { throw new Error('must not write') },
  })
  await assert.rejects(invalid('user-1', (current) => current), /账户设置版本无效/)
})

test('the Supabase adapter conditions writes on the observed updated_at revision', () => {
  assert.match(adapter, /select\('layout,updated_at'\)/)
  assert.match(adapter, /\.eq\('updated_at', expectedUpdatedAt\)/)
  assert.match(adapter, /updated_at: nextUpdatedAt/)
  assert.match(adapter, /invalidateUserSettings\(userId\)/)
})

test('all application JSONB writers use the common CAS helper', () => {
  for (const source of [app, home, workspace, settings]) {
    assert.doesNotMatch(source, /from\('user_settings'\)[\s\S]{0,180}?\.update\(/)
    assert.match(source, /updateUserSettings/)
  }
  assert.match(home, /mergeHomeLayoutSettings\([\s\S]+\['version', 'activeTemplate', 'layouts', 'template', 'density', 'widgets'\]/)
  assert.match(settings, /maxAttempts: 1/)
  assert.match(settings, /备份中的个人设置缺少布局数据/)
  assert.match(app, /recordRecentBookmark\(readWorkspacePreferences\(layout\), bookmarkId\)/)
})
