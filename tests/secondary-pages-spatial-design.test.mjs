import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [settings, auth, publicPage, css, entry] = await Promise.all([
  readFile(new URL('../src/pages/SettingsPage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/AuthPage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/PublicPage.vue', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/secondary-pages-redesign.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/main.ts', import.meta.url), 'utf8'),
])

test('settings keeps all functional sections while using a scoped Spatial Life layout', () => {
  assert.match(settings, /class="settings-view settings-view-spatial"/)
  for (const section of ['security', 'profile', 'appearance', 'search', 'privacy', 'backup']) {
    assert.ok(settings.includes("activeSettingsSection === '" + section + "'"))
  }
  assert.match(settings, /class="settings-nav-item"/)
  assert.match(settings, /class="settings-actions"/)
  assert.match(css, /\.settings-view-spatial \.settings-shell/)
  assert.match(css, /\.settings-view-spatial \.settings-nav/)
})

test('settings controls, visual presets and private backup surfaces remain present', () => {
  assert.match(settings, /FOUR SIGNATURE DIRECTIONS/)
  assert.match(settings, /自定义背景图片/)
  assert.match(settings, /确认合并恢复/)
  assert.match(css, /\.settings-view-spatial \.visual-primary-grid/)
  assert.match(css, /\.settings-view-spatial \.backup-restore-preview/)
  assert.match(css, /@media \(max-width: 420px\)/)
})

test('authentication routes receive the redesign without altering form actions', () => {
  assert.match(auth, /class="auth-layout auth-layout-spatial"/)
  assert.match(auth, /class="auth-card auth-card-spatial glass-panel"/)
  assert.match(auth, /@submit\.prevent="submit"/)
  assert.match(auth, /@click="resetPassword"/)
  assert.match(css, /\.auth-layout-spatial \.auth-card-spatial/)
})

test('public profiles use an editorial composition and preserve their data paths', () => {
  assert.match(publicPage, /class="public-page-view public-page-view-spatial"/)
  assert.match(publicPage, /get_public_page/)
  assert.match(publicPage, /get_public_bookmarks/)
  assert.match(publicPage, /profile\.public_email/)
  assert.match(publicPage, /profile\.github_url/)
  assert.match(css, /\.public-page-view-spatial \.public-profile-card/)
  assert.match(css, /grid-template-columns: 108px minmax\(0,1fr\)/)
})

test('secondary styles stay route-scoped, responsive and reduced-motion aware', () => {
  assert.match(entry, /workspace-redesign\.css'[\s\S]*secondary-pages-redesign\.css'/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/)
  assert.match(css, /\.settings-view-spatial/)
  assert.match(css, /\.auth-layout-spatial/)
  assert.match(css, /\.public-page-view-spatial/)
})
