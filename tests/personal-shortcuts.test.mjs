import test from 'node:test'
import assert from 'node:assert/strict'
import { PERSONAL_SHORTCUTS, normalizeShortcutUrl, getMissingPersonalShortcuts, buildPersonalShortcutRows } from '../src/lib/personal-shortcuts.mjs'

test('个人服务地址不再硬编码进所有用户共用的前端资源', () => {
  assert.deepEqual(PERSONAL_SHORTCUTS, [])
})

test('网址规范化会忽略主机名大小写、www、查询参数和末尾斜杠', () => {
  assert.equal(normalizeShortcutUrl('https://www.Pan.Alaxee.cc/?from=test#top'), 'pan.alaxee.cc')
})

test('旧版私人入口预设导入接口安全返回空列表', () => {
  assert.deepEqual(getMissingPersonalShortcuts([]), [])
  assert.deepEqual(buildPersonalShortcutRows([], ['pan']), [])
})
