import test from 'node:test'
import assert from 'node:assert/strict'
import { buildQuickActionPayload, normalizeQuickActionUrl } from '../src/lib/quick-actions.mjs'

const userId = '00000000-0000-4000-8000-000000000001'

test('快捷入口会自动补全 HTTPS 并绑定当前账号', () => {
  const row = buildQuickActionPayload('bookmark', { title: 'GitHub', url: 'github.com/alaxee99' }, userId, 8)
  assert.equal(row.url, 'https://github.com/alaxee99')
  assert.equal(row.user_id, userId)
  assert.equal(row.is_public, false)
  assert.equal(row.sort_order, 8)
})

test('快捷入口默认图标和分类有安全兜底', () => {
  const row = buildQuickActionPayload('bookmark', { title: '网站', url: 'https://example.com', icon: ' ', category: ' ' }, userId)
  assert.equal(row.icon, '↗')
  assert.equal(row.category, '常用')
})

test('快捷入口拒绝无效网址和危险协议', () => {
  assert.throws(() => normalizeQuickActionUrl('javascript:alert(1)'), /HTTP 或 HTTPS/)
  assert.throws(() => normalizeQuickActionUrl(''), /网址/)
  assert.throws(() => normalizeQuickActionUrl('bad value'), /网址格式/)
})

test('快捷入口标题、分类和图标长度受限制', () => {
  assert.throws(() => buildQuickActionPayload('bookmark', { title: 'x'.repeat(81), url: 'example.com' }, userId), /80/)
  assert.throws(() => buildQuickActionPayload('bookmark', { title: 'x', url: 'example.com', category: 'c'.repeat(41) }, userId), /40/)
  assert.throws(() => buildQuickActionPayload('bookmark', { title: 'x', url: 'example.com', icon: 'i'.repeat(33) }, userId), /32/)
})

test('快速新增待办时保存优先级和有效截止日期', () => {
  const row = buildQuickActionPayload('todo', { title: '完成版本', priority: 'high', due_at: '2026-11-01T10:00' }, userId)
  assert.equal(row.priority, 'high')
  assert.equal(row.user_id, userId)
  assert.equal(typeof row.due_at, 'string')
})

test('无效待办优先级会回退到普通', () => {
  const row = buildQuickActionPayload('todo', { title: '任务', priority: 'urgent' }, userId)
  assert.equal(row.priority, 'normal')
  assert.equal(row.due_at, null)
})

test('待办标题必须存在且不超过 240 字', () => {
  assert.throws(() => buildQuickActionPayload('todo', { title: ' ' }, userId), /待办内容/)
  assert.throws(() => buildQuickActionPayload('todo', { title: 'x'.repeat(241) }, userId), /240/)
})

test('待办截止时间必须有效', () => {
  assert.throws(() => buildQuickActionPayload('todo', { title: '任务', due_at: 'invalid' }, userId), /截止时间无效/)
})

test('快速新增笔记默认标题为随手记', () => {
  const row = buildQuickActionPayload('note', { content: '一条灵感' }, userId)
  assert.equal(row.title, '随手记')
  assert.equal(row.content, '一条灵感')
  assert.equal(row.is_pinned, false)
})

test('笔记内容必须存在且不超过数据库限制', () => {
  assert.throws(() => buildQuickActionPayload('note', { content: ' ' }, userId), /笔记内容/)
  assert.throws(() => buildQuickActionPayload('note', { content: 'x'.repeat(50_001) }, userId), /50000/)
})

test('所有快速操作都必须绑定当前账号', () => {
  for (const kind of ['bookmark', 'todo', 'note']) {
    assert.throws(() => buildQuickActionPayload(kind, { title: 'x', url: 'example.com', content: 'x' }, ''), /重新登录/)
  }
})

test('拒绝未知的快速操作类型', () => {
  assert.throws(() => buildQuickActionPayload('admin', {}, userId), /不支持/)
})
