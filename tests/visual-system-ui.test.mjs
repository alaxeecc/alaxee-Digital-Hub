import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const css = await readFile(new URL('../src/styles/main.css', import.meta.url), 'utf8')
const app = await readFile(new URL('../src/App.vue', import.meta.url), 'utf8')
const settings = await readFile(new URL('../src/pages/SettingsPage.vue', import.meta.url), 'utf8')
const fluidBackdrop = await readFile(new URL('../src/components/FluidBackdrop.vue', import.meta.url), 'utf8')
const visualPreferences = await readFile(new URL('../src/lib/visual-preferences.mjs', import.meta.url), 'utf8')
const home = await readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8')
const userSettings = await readFile(new URL('../src/lib/user-settings.ts', import.meta.url), 'utf8')
const storageMedia = await readFile(new URL('../src/lib/storage-media.ts', import.meta.url), 'utf8')
const sql = await readFile(new URL('../supabase/migrations/0003_wallpapers_storage.sql', import.meta.url), 'utf8')

test('app includes a decorative ambient layer that never intercepts pointer input', () => {
  assert.match(app, /class="ambient-backdrop" aria-hidden="true"/)
  assert.match(css, /\.ambient-backdrop\s*\{[^}]*pointer-events:\s*none/s)
})

test('visual system offers multiple animated preset backgrounds', () => {
  for (const preset of ['aurora', 'solstice', 'prism', 'nocturne', 'observatory']) {
    assert.match(css, new RegExp(`data-visual-preset=['"]${preset}['"]`))
  }
  assert.match(css, /@keyframes alaxee-ambient-drift/)
  assert.match(css, /@keyframes alaxee-particle-float/)
})

test('motion intensity and reduced-motion preferences are respected', () => {
  assert.match(css, /data-motion='subtle'/)
  assert.match(css, /data-motion='off'/)
  assert.match(css, /prefers-reduced-motion:\s*reduce/)
})

test('wallpaper mode overlays and softens effects instead of hiding the image', () => {
  assert.match(css, /data-wallpaper='true'/)
  assert.match(css, /--wallpaper-image/)
  assert.match(css, /--wallpaper-overlay/)
  assert.match(settings, /自定义背景图片/)
  assert.match(settings, /背景柔化/)
})

test('settings expose theme preset selection, motion intensity and local wallpaper selection', () => {
  assert.match(settings, /VISUAL_PRESETS/)
  assert.match(settings, /灵动 · 完整动态/)
  assert.match(settings, /type="file" accept="image\/jpeg,image\/png,image\/webp"/)
  assert.match(settings, /createWallpaperStorageReference/)
})

test('application reloads private visual settings through the shared signed-image URL cache', () => {
  assert.match(app, /loadUserSettings\(userId\)/)
  assert.match(userSettings, /select\('theme,accent,search_provider,weather_city,layout'\)/)
  assert.match(app, /getCachedStorageSignedUrl\('wallpapers', userId, path, 86_400\)/)
  assert.match(app, /getCachedStorageSignedUrl\('avatars', userId, path, 86_400\)/)
  assert.match(storageMedia, /createSignedUrl\(path, expiresIn\)/)
  assert.match(app, /alaxee:visual-preferences-updated/)
})

test('home layout serialization preserves theme and wallpaper metadata', () => {
  assert.match(home, /function readLayoutMetadata/)
  assert.match(home, /保留视觉主题、壁纸以及未来新增的布局元数据/)
  assert.match(home, /\.\.\.layoutMetadata\.value/)
})

test('wallpapers bucket is private and only owner-scoped policies are granted', () => {
  assert.match(sql, /'wallpapers',\s*'wallpapers',\s*false/s)
  assert.match(sql, /bucket_id = 'wallpapers'[\s\S]*?storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)\)::text/)
  assert.doesNotMatch(sql, /to anon/)
  assert.doesNotMatch(sql, /public\.avatar_owner_has_public_page/)
})

test('the Observatory WebGL composition is opt-in and production keeps the CSS fallback', () => {
  assert.ok(fluidBackdrop.includes("import('fluid-core')"))
  assert.match(fluidBackdrop, /import\.meta\.env\.DEV[\s\S]*VITE_ENABLE_FLUID_BACKDROP === 'true'/)
  assert.ok(fluidBackdrop.includes("field: 'topo'"))
  assert.ok(fluidBackdrop.includes("layer: { field: 'flow'"))
  assert.ok(fluidBackdrop.includes("layer2: { field: 'chladni'"))
  assert.ok(fluidBackdrop.includes('instance?.destroy()'))
  assert.ok(fluidBackdrop.includes('return WEBGL_BACKDROP_ENABLED'))
  assert.ok(css.includes(":root[data-visual-preset='observatory'] .glass-panel"))
  assert.ok(visualPreferences.includes("id: 'observatory', name: '流动观测站'"))
})
test('each visual preset has its own animated texture rather than only a different color palette', () => {
  const signatures = [
    ["aurora", 'repeating-linear-gradient(164deg', 'alaxee-aurora-ribbon'],
    ["solstice", 'repeating-conic-gradient(from 218deg', 'alaxee-solstice-rays'],
    ["prism", 'conic-gradient(from 35deg', 'alaxee-prism-refraction'],
    ["nocturne", 'linear-gradient(90deg, rgba(102,213,211,.075)', 'alaxee-nocturne-ripple'],
  ]
  for (const [preset, texture, animation] of signatures) {
    assert.match(css, new RegExp(`data-visual-preset=['"]${preset}['"]\\] \\.ambient-backdrop::after`))
    assert.ok(css.includes(texture), `${preset} texture is missing`)
    assert.match(css, new RegExp(`@keyframes ${animation}`))
  }
})
