import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (relativePath) => readFile(path.join(root, relativePath), 'utf8')

test('theme module exports the visual preference applier used by the app shell', async () => {
  const [theme, app] = await Promise.all([
    read('src/lib/theme.ts'),
    read('src/App.vue'),
  ])
  assert.match(theme, /export\s+function\s+applyVisualPreferences\s*\(/)
  assert.match(app, /import\s*\{[^}]*\bapplyVisualPreferences\b[^}]*\}\s*from\s*['"]\.\/lib\/theme['"]/) 
  assert.match(app, /applyVisualPreferences\(/)
})

test('settings page merges visual preferences into the existing layout JSON during save', async () => {
  // 实现演进说明：早先用 `shallowRef<unknown>` 缓存整份 layout JSON 以规避 TS2589，
  // 现在改为每次保存时通过 updateUserSettings 的读取-合并回调写回，
  // 不再长期持有递归 JSON 的响应式引用——同样规避了深层类型实例化，且并发更安全。
  const settings = await read('src/pages/SettingsPage.vue')
  assert.match(settings, /import\s*\{[^}]*\bwriteVisualPreferences\b[^}]*\}\s*from\s*['"][^'"]*visual-preferences/)
  assert.match(settings, /writeVisualPreferences\(currentLayout,\s*visualToSave\)/)
  assert.match(settings, /updateUserSettings\(/)
  // 不允许再出现会把递归 JSON 塞进 deep reactive 的写法
  assert.doesNotMatch(settings, /const\s+settingsLayout\s*=\s*ref</)
})
