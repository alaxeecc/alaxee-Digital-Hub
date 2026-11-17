import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const [mainCss, layoutCss] = await Promise.all([
  readFile(new URL('../src/styles/main.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/styles/layout-system.css', import.meta.url), 'utf8'),
])
const css = `${mainCss}\n${layoutCss}`
const app = await readFile(new URL('../src/App.vue', import.meta.url), 'utf8')
const settings = await readFile(new URL('../src/pages/SettingsPage.vue', import.meta.url), 'utf8')
const workspace = await readFile(new URL('../src/pages/WorkspacePage.vue', import.meta.url), 'utf8')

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
  assert.match(settings, /自动裁切、压缩/)
  assert.doesNotMatch(settings, /头像图片 URL/)
})


test('avatar files are uploaded to private storage and database keeps a storage reference', () => {
  assert.match(settings, /supabase\.storage\.from\('avatars'\)\.upload/)
  assert.match(settings, /createAvatarStorageReference\(uploadedAvatarPath\)/)
  assert.match(settings, /avatarToSave/)
  assert.doesNotMatch(settings, /avatar_url:\s*cleanAvatar/)
})

test('workspace bookmark collections grow with their content instead of creating a nested scroll region', () => {
  assert.match(css, /\.main-content[\s\S]*?width:\s*min\(1920px/)
  assert.match(css, /\.bookmark-managed-list\s*\{[\s\S]*?display:\s*grid;[\s\S]*?max-height:\s*none;[\s\S]*?overflow:\s*visible/)
  assert.doesNotMatch(css, /\.bookmark-managed-list\s*\{[^}]*max-height:\s*(?:min\(|\d)/)
  assert.match(css, /\.workspace-grid\s*\{[\s\S]*?align-items:\s*start/)
  assert.match(css, /\.todo-panel \.managed-list[\s\S]*?max-height:/)
  assert.match(workspace, /class="managed-list bookmark-managed-list"/)
})

test('replacing an avatar does not delete old private files referenced by existing backups', () => {
  assert.match(settings, /保留旧头像文件[\s\S]*?已导出的备份/)
  assert.doesNotMatch(settings, /remove\(\[previousStoragePath\]\)/)
})

test('restoring a backup resolves its private avatar reference and refreshes the account menu', () => {
  const restoreSection = settings.slice(settings.indexOf('async function restoreBackup'), settings.indexOf('async function toggleBookmarkPublic'))
  assert.match(restoreSection, /isAvatarStorageReference\(restoredAvatar\)/)
  assert.match(restoreSection, /getCachedStorageSignedUrl\('avatars', accountId, storagePath, 86_400\)/)
  assert.match(restoreSection, /alaxee:profile-updated/)
})


test('home clock card is compact and reserves space for the final digit', () => {
  assert.match(css, /\.hero-card \{[^}]*min-height:\s*138px/s)
  assert.match(css, /\.hero-card \.clock-display \{[^}]*padding-right:\s*\.18em/s)
  assert.match(css, /\.hero-card \.clock-display \{[^}]*letter-spacing:\s*-\.04em/s)
})
