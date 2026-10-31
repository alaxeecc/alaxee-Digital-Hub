import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BACKUP_APP_NAME,
  BACKUP_FORMAT_VERSION,
  buildRestorePlan,
  createBackupDocument,
  validateBackupDocument,
} from '../src/lib/backup-utils.mjs'

const accountId = '1f3b2d4a-5c6e-4f70-8a90-bcdef1234567'
const otherAccountId = '2f3b2d4a-5c6e-4f70-8a90-bcdef1234567'
const bookmarkId = '3f3b2d4a-5c6e-4f70-8a90-bcdef1234567'
const todoId = '4f3b2d4a-5c6e-4f70-8a90-bcdef1234567'
const noteId = '5f3b2d4a-5c6e-4f70-8a90-bcdef1234567'

function sampleBackup(overrides = {}) {
  return {
    app: BACKUP_APP_NAME,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: '2026-10-31T08:00:00.000Z',
    accountId,
    data: {
      profile: { user_id: accountId, display_name: 'Alaxee', avatar_url: null, bio: '个人空间' },
      settings: { user_id: accountId, theme: 'dark', accent: '#7c9cff', search_provider: 'google', weather_city: 'Shanghai', layout: { density: 'comfortable' } },
      publicPage: { user_id: accountId, slug: 'alaxee', is_enabled: false, display_name: 'Alaxee', bio: '', avatar_url: null, public_email: null, github_url: null },
      bookmarks: [{ id: bookmarkId, user_id: accountId, title: '示例网站', url: 'https://example.com', icon: '↗', category: '常用', is_public: false, sort_order: 0 }],
      todos: [{ id: todoId, user_id: accountId, title: '完成备份', is_completed: false, priority: 'high', due_at: null, sort_order: 0 }],
      notes: [{ id: noteId, user_id: accountId, title: '备忘', content: '内容', is_pinned: true }],
    },
    ...overrides,
  }
}

test('生成的备份包含版本、账号和完整数据集合', () => {
  const backup = createBackupDocument({
    accountId,
    exportedAt: '2026-10-31T08:00:00.000Z',
    profile: { user_id: accountId, display_name: 'Alaxee', avatar_url: null, bio: '' },
    settings: { user_id: accountId, theme: 'dark', accent: '#7c9cff', search_provider: 'google', weather_city: '', layout: {} },
    publicPage: null,
    bookmarks: [{ id: bookmarkId, user_id: accountId, title: '网站', url: 'https://example.com', icon: '↗', category: '常用', is_public: false, sort_order: 0 }],
    todos: [],
    notes: [],
  })
  assert.equal(backup.app, BACKUP_APP_NAME)
  assert.equal(backup.formatVersion, BACKUP_FORMAT_VERSION)
  assert.equal(backup.accountId, accountId)
  assert.equal(backup.data.bookmarks.length, 1)
  assert.equal(Object.hasOwn(backup.data.bookmarks[0], 'user_id'), false)
  assert.doesNotThrow(() => JSON.stringify(backup))
})

test('拒绝缺少账号标识的备份导出请求', () => {
  assert.throws(() => createBackupDocument({ profile: null }), /账号标识/)
})

test('接受结构完整且属于当前账号的备份', () => {
  const result = validateBackupDocument(sampleBackup(), accountId)
  assert.equal(result.valid, true)
  if (result.valid) {
    assert.equal(result.accountId, accountId)
    assert.deepEqual(result.summary, { bookmarks: 1, todos: 1, notes: 1, hasProfile: true, hasSettings: true, hasPublicPage: true })
    assert.equal(Object.hasOwn(result.data.bookmarks[0], 'user_id'), false)
  }
})

test('拒绝恢复到不同账号，避免跨账号写入', () => {
  const result = validateBackupDocument(sampleBackup(), otherAccountId)
  assert.equal(result.valid, false)
  if (!result.valid) assert.match(result.error, /同一个账号/)
})

test('拒绝其他应用生成的文件', () => {
  const input = sampleBackup({ app: 'Other App' })
  const result = validateBackupDocument(input, accountId)
  assert.equal(result.valid, false)
})

test('拒绝不支持的备份版本', () => {
  const input = sampleBackup({ formatVersion: 99 })
  const result = validateBackupDocument(input, accountId)
  assert.equal(result.valid, false)
})

test('拒绝无效网址或无效快捷入口 ID', () => {
  const input = sampleBackup()
  input.data.bookmarks[0].url = 'javascript:alert(1)'
  assert.equal(validateBackupDocument(input, accountId).valid, false)
  input.data.bookmarks[0].url = 'https://example.com'
  input.data.bookmarks[0].id = 'not-a-uuid'
  assert.equal(validateBackupDocument(input, accountId).valid, false)
})

test('拒绝重复记录 ID，避免 upsert 产生歧义', () => {
  const input = sampleBackup()
  input.data.bookmarks.push({ ...input.data.bookmarks[0] })
  assert.equal(validateBackupDocument(input, accountId).valid, false)
})

test('拒绝无效待办优先级和无效日期', () => {
  const input = sampleBackup()
  input.data.todos[0].priority = 'urgent'
  assert.equal(validateBackupDocument(input, accountId).valid, false)
  input.data.todos[0].priority = 'high'
  input.data.todos[0].due_at = 'not-a-date'
  assert.equal(validateBackupDocument(input, accountId).valid, false)
})

test('拒绝超过数据库限制的笔记内容', () => {
  const input = sampleBackup()
  input.data.notes[0].content = 'x'.repeat(50001)
  assert.equal(validateBackupDocument(input, accountId).valid, false)
})

test('允许空的快捷入口、待办和笔记集合', () => {
  const input = sampleBackup()
  input.data.bookmarks = []
  input.data.todos = []
  input.data.notes = []
  const result = validateBackupDocument(input, accountId)
  assert.equal(result.valid, true)
  if (result.valid) assert.deepEqual(result.summary, { bookmarks: 0, todos: 0, notes: 0, hasProfile: true, hasSettings: true, hasPublicPage: true })
})

test('恢复计划会覆盖为当前账号 ID，不信任文件中的 user_id', () => {
  const validation = validateBackupDocument(sampleBackup(), accountId)
  assert.equal(validation.valid, true)
  if (!validation.valid) return
  const plan = buildRestorePlan(validation.data, otherAccountId)
  assert.equal(plan.bookmarks[0].user_id, otherAccountId)
  assert.equal(plan.todos[0].user_id, otherAccountId)
  assert.equal(plan.notes[0].user_id, otherAccountId)
  assert.equal(plan.profile.user_id, otherAccountId)
  assert.equal(Object.hasOwn(plan.bookmarks[0], 'user_id'), true)
})

test('恢复计划拒绝无效的当前账号', () => {
  const validation = validateBackupDocument(sampleBackup(), accountId)
  assert.equal(validation.valid, true)
  if (!validation.valid) return
  assert.throws(() => buildRestorePlan(validation.data, ''), /当前账号无效/)
})

test('拒绝不符合 HTTPS 规则的头像和公开页链接', () => {
  const input = sampleBackup()
  input.data.profile.avatar_url = 'http://example.com/avatar.png'
  assert.equal(validateBackupDocument(input, accountId).valid, false)
  input.data.profile.avatar_url = null
  input.data.publicPage.github_url = 'https://github.com/not/a/user'
  assert.equal(validateBackupDocument(input, accountId).valid, false)
})

test('拒绝非法强调色和过长天气城市', () => {
  const input = sampleBackup()
  input.data.settings.accent = 'blue'
  assert.equal(validateBackupDocument(input, accountId).valid, false)
  input.data.settings.accent = '#7c9cff'
  input.data.settings.weather_city = 'x'.repeat(101)
  assert.equal(validateBackupDocument(input, accountId).valid, false)
})

test('拒绝超出安全上限的记录数量', () => {
  const input = sampleBackup()
  input.data.notes = Array.from({ length: 5001 }, (_, index) => ({
    id: `${String(index + 1).padStart(8, '0')}-5c6e-4f70-8a90-bcdef1234567`,
    title: '标题', content: '', is_pinned: false,
  }))
  assert.equal(validateBackupDocument(input, accountId).valid, false)
})

test('恢复计划不保留备份文件里伪造的 user_id', () => {
  const input = sampleBackup()
  input.data.notes[0].user_id = otherAccountId
  const validation = validateBackupDocument(input, accountId)
  assert.equal(validation.valid, true)
  if (!validation.valid) return
  const plan = buildRestorePlan(validation.data, accountId)
  assert.equal(plan.notes[0].user_id, accountId)
})


test('导出时拒绝超过恢复上限的集合，避免生成无法导入的文件', () => {
  const tooManyNotes = Array.from({ length: 5001 }, (_, index) => ({
    id: `${String(index + 1).padStart(8, '0')}-5c6e-4f70-8a90-bcdef1234567`,
    title: '标题', content: '', is_pinned: false,
  }))
  assert.throws(() => createBackupDocument({
    accountId, exportedAt: '2026-10-31T08:00:00.000Z',
    profile: null, settings: null, publicPage: null, notes: tooManyNotes,
  }), /无法生成可恢复的备份/)
})


test('拒绝缺少布局对象或无效创建时间的设置数据', () => {
  const input = sampleBackup()
  input.data.settings.layout = null
  assert.equal(validateBackupDocument(input, accountId).valid, false)
  input.data.settings.layout = {}
  input.data.settings.created_at = null
  assert.equal(validateBackupDocument(input, accountId).valid, false)
})

test('accepts private avatar storage references belonging to the backup account', () => {
  const input = sampleBackup()
  const avatarReference = `storage:avatars/${accountId}/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.webp`
  input.data.profile.avatar_url = avatarReference
  input.data.publicPage.avatar_url = avatarReference
  assert.equal(validateBackupDocument(input, accountId).valid, true)
})

test('rejects private avatar storage references belonging to another account', () => {
  const input = sampleBackup()
  input.data.profile.avatar_url = `storage:avatars/${otherAccountId}/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.webp`
  assert.equal(validateBackupDocument(input, accountId).valid, false)

  input.data.profile.avatar_url = null
  input.data.publicPage.avatar_url = `storage:avatars/${otherAccountId}/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.webp`
  assert.equal(validateBackupDocument(input, accountId).valid, false)
})

test('私人壁纸备份引用只能属于生成备份的账号', () => {
  const input = sampleBackup()
  const imageId = '123e4567-e89b-42d3-a456-426614174001'
  input.data.settings.layout.visual = {
    preset: 'aurora',
    motion: 'full',
    wallpaperRef: `storage:wallpapers/${accountId}/${imageId}.webp`,
  }
  assert.equal(validateBackupDocument(input, accountId).valid, true)
  input.data.settings.layout.visual.wallpaperRef = `storage:wallpapers/${otherAccountId}/${imageId}.webp`
  assert.equal(validateBackupDocument(input, accountId).valid, false)
})
