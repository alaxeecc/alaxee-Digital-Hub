import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const css = await readFile(new URL('../src/styles/main.css', import.meta.url), 'utf8')
const app = await readFile(new URL('../src/App.vue', import.meta.url), 'utf8')
const settings = await readFile(new URL('../src/pages/SettingsPage.vue', import.meta.url), 'utf8')

test('native select menus define readable dark and light option colors', () => {
  assert.match(css, /option,\s*optgroup\s*\{[^}]*background-color:\s*#18223a;[^}]*color:\s*#f4f5ff;/s)
  assert.match(css, /:root\[data-theme='light'\]\s+option,\s*:root\[data-theme='light'\]\s+optgroup\s*\{[^}]*background-color:\s*#fff;[^}]*color:\s*#24263d;/s)
  assert.match(css, /select,\s*select\.text-input[\s\S]*?color-scheme:\s*dark;/)
})

test('account control has an actionable popover and accessible menu roles', () => {
  assert.match(app, /class="account-trigger"[^>]*aria-expanded=/)
  assert.match(app, /class="account-popover" role="menu"/)
  assert.match(app, /个人资料与设置/)
  assert.match(app, /打开工作台/)
  assert.match(app, /退出登录/)
})

test('profile page uses local image selection and preview instead of requiring an image URL', () => {
  assert.match(settings, /type="file" accept="image\/png,image\/jpeg,image\/webp,image\/gif"/)
  assert.match(settings, /:src="avatarUrl" alt="头像预览"/)
  assert.match(settings, /自动裁切为正方形并压缩/)
  assert.doesNotMatch(settings, /头像图片 URL/)
})
