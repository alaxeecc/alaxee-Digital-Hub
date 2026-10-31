import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PERSONAL_SHORTCUTS,
  buildPersonalShortcutRows,
  getMissingPersonalShortcuts,
  normalizeShortcutUrl,
} from '../src/lib/personal-shortcuts.mjs'

test('个人入口建议清单包含五个自有服务和 GitHub', () => {
  assert.deepEqual(PERSONAL_SHORTCUTS.map((item) => item.id), ['pan', 'status', 'img', 'node', 'usage', 'github'])
})

test('个人入口默认全部为私人，不会自动公开', () => {
  assert.ok(PERSONAL_SHORTCUTS.every((item) => item.is_public === false))
})

test('规范化网址会忽略大小写、www、查询参数和末尾斜杠', () => {
  assert.equal(normalizeShortcutUrl('HTTPS://WWW.PAN.ALAXEE.CC/?from=test#top'), 'pan.alaxee.cc')
})

test('拒绝非 HTTP(S) 协议和错误网址', () => {
  assert.equal(normalizeShortcutUrl('javascript:alert(1)'), '')
  assert.equal(normalizeShortcutUrl('not a url'), '')
  assert.equal(normalizeShortcutUrl(''), '')
})

test('HTTP 与 HTTPS 的同一网址会被识别为重复入口', () => {
  const missing = getMissingPersonalShortcuts([{ url: 'http://pan.alaxee.cc/' }])
  assert.equal(missing.some((item) => item.id === 'pan'), false)
})

test('没有任何入口时返回全部六个建议入口', () => {
  assert.equal(getMissingPersonalShortcuts([]).length, 6)
})

test('已经存在的入口不会重复导入', () => {
  const missing = getMissingPersonalShortcuts([{ url: 'https://pan.alaxee.cc' }, { url: 'https://github.com/alaxee99/' }])
  assert.deepEqual(missing.map((item) => item.id), ['status', 'img', 'node', 'usage'])
})

test('部分选择只生成用户明确勾选的入口', () => {
  const rows = buildPersonalShortcutRows([], ['pan', 'github'])
  assert.deepEqual(rows.map((item) => item.title), ['Pan', 'GitHub'])
})

test('新导入的入口全部保持私人', () => {
  const rows = buildPersonalShortcutRows([], ['pan', 'status', 'github'])
  assert.ok(rows.every((item) => item.is_public === false))
})

test('导入顺序接在当前入口排序末尾', () => {
  const rows = buildPersonalShortcutRows([{ url: 'https://example.com', sort_order: 4 }], ['pan', 'github'])
  assert.deepEqual(rows.map((item) => item.sort_order), [5, 6])
})

test('重复调用时不会再次生成已存在入口', () => {
  const first = buildPersonalShortcutRows([], ['pan'])
  const afterImport = [{ url: first[0].url, sort_order: first[0].sort_order }]
  assert.deepEqual(buildPersonalShortcutRows(afterImport, ['pan']), [])
})

test('空选择不生成任何数据库记录', () => {
  assert.deepEqual(buildPersonalShortcutRows([], []), [])
})
