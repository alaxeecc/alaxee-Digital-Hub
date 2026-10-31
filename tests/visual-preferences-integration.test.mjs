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

test('settings page keeps recursive JSON in a shallow ref to avoid excessive Vue type expansion', async () => {
  const settings = await read('src/pages/SettingsPage.vue')
  assert.match(settings, /import\s*\{[^}]*\bshallowRef\b[^}]*\}\s*from\s*['"]vue['"]/) 
  assert.match(settings, /const\s+settingsLayout\s*=\s*shallowRef<unknown>\(\{\}\)/)
  assert.match(settings, /writeVisualPreferences\(settingsLayout\.value/)
})
