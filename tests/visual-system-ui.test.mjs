import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeVisualPreferences, VISUAL_PRESETS } from '../src/lib/visual-preferences.mjs'
import { readFile } from 'node:fs/promises'

const css = await readFile(new URL('../src/styles/main.css', import.meta.url), 'utf8')
const layoutCss = await readFile(new URL('../src/styles/layout-system.css', import.meta.url), 'utf8')
const app = await readFile(new URL('../src/App.vue', import.meta.url), 'utf8')
const settings = await readFile(new URL('../src/pages/SettingsPage.vue', import.meta.url), 'utf8')
const observatoryArtwork = await readFile(new URL('../src/components/ObservatoryArtwork.vue', import.meta.url), 'utf8')
const atelierArtwork = await readFile(new URL('../src/components/AtelierArtwork.vue', import.meta.url), 'utf8')
const packageJson = await readFile(new URL('../package.json', import.meta.url), 'utf8')
const visualPreferences = await readFile(new URL('../src/lib/visual-preferences.mjs', import.meta.url), 'utf8')
const home = await readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8')
const userSettings = await readFile(new URL('../src/lib/user-settings.ts', import.meta.url), 'utf8')
const storageMedia = await readFile(new URL('../src/lib/storage-media.ts', import.meta.url), 'utf8')
const sql = await readFile(new URL('../supabase/migrations/20261108082312_0003_wallpapers_storage.sql', import.meta.url), 'utf8')
const viteConfig = await readFile(new URL('../vite.config.ts', import.meta.url), 'utf8')

test('Cloudflare preview builds expose the exact source commit for trustworthy browser QA', () => {
  assert.ok(viteConfig.includes('CF_PAGES_COMMIT_SHA'))
  assert.ok(viteConfig.includes("name: 'alaxee-build-sha'"))
  assert.ok(viteConfig.includes('content: commitSha'))
  assert.ok(atelierArtwork.includes('VOL. 01 — OPEN EDITION'))
  assert.doesNotMatch(atelierArtwork, /NOTES ON A DIGITAL LIFE/)
})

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

test('legacy Observatory preferences migrate to a current theme without exposing a fifth choice', () => {
  assert.ok(app.includes('<ObservatoryArtwork />'))
  assert.ok(observatoryArtwork.includes('class="observatory-artwork"'))
  assert.ok(observatoryArtwork.includes('class="observatory-map"'))
  assert.ok(observatoryArtwork.includes('class="observatory-contours"'))
  assert.ok(observatoryArtwork.includes('class="observatory-routes"'))
  assert.ok(observatoryArtwork.includes('class="observatory-nodes"'))
  assert.ok(layoutCss.includes('.observatory-routes'))
  assert.ok(layoutCss.includes('counter(signal-node, decimal-leading-zero)'))
  assert.ok(!packageJson.includes('fluid-core'))
  assert.match(css, /@keyframes observatory-scan-pass/)
  assert.match(css, /@keyframes observatory-beacon-pulse/)
  assert.match(css, /data-motion='off'.*observatory-scan/s)
  assert.ok(!app.includes('FluidBackdrop'))
  assert.deepEqual(VISUAL_PRESETS.map(({ id }) => id), ['nebula', 'abyss', 'ember', 'moonlit'])
  assert.equal(normalizeVisualPreferences({ preset: 'observatory' }).preset, 'abyss')
  assert.equal(VISUAL_PRESETS.some(({ id }) => id === 'observatory'), false)
})
test('each visual preset has its own animated texture rather than only a different color palette', () => {
  const signatures = [
    ["nebula", 'repeating-radial-gradient(ellipse at 58% 46%', 'nebula-drift'],
    ["abyss", 'repeating-radial-gradient(ellipse at 24% 58%', 'abyss-current'],
    ["ember", 'repeating-linear-gradient(115deg', 'ember-drift'],
    ["moonlit", 'repeating-radial-gradient(ellipse at 50% 120%', 'moon-mist'],
  ]
  for (const [preset, texture, animation] of signatures) {
    assert.ok(css.includes(`data-visual-preset='${preset}']:not([data-wallpaper='true']) .ambient-backdrop::after`))
    assert.ok(css.includes(texture), `${preset} texture is missing`)
    assert.match(css, new RegExp(`@keyframes ${animation}`))
  }
})


test('four primary visual identity names are present in the gallery source', () => {
  for (const name of ["id: 'nebula', name: '星云漫游'","id: 'abyss', name: '深海潮汐'","id: 'ember', name: '暮光熔金'","id: 'moonlit', name: '月雾庭园'"]) assert.ok(visualPreferences.includes(name))
  assert.ok(settings.includes('FOUR SIGNATURE DIRECTIONS'))
  assert.doesNotMatch(settings, /ALAXEE RESONANCE|legacy-visual-presets|兼容旧主题/)
  assert.ok(layoutCss.includes('max-width: 1680px'))
  assert.ok(layoutCss.includes('max-width: none;\n  justify-self: stretch;'))
})

test('Signal Atlas and Editorial Canvas are distinct composition prototypes, not palette-only presets', () => {
  assert.ok(app.includes('<AtelierArtwork />'))
  assert.ok(atelierArtwork.includes('class="atelier-artwork"'))
  assert.ok(atelierArtwork.includes('class="atelier-print"'))
  assert.ok(atelierArtwork.includes('class="atelier-columns"'))
  assert.ok(layoutCss.includes('.atelier-columns'))
  assert.ok(css.includes(":root[data-visual-preset='atelier'] .hero-card"))
  assert.ok(css.includes('--atelier-accent: #aaa5ec'))
  assert.ok(css.includes('--atelier-accent: #687fe0'))
  assert.match(css, /backdrop-filter:\s*blur\(22px\)/)
  assert.doesNotMatch(css, /backdrop-filter:\s*none !important/)
  assert.ok(layoutCss.includes(":root[data-visual-preset='atelier'] .workspace-teaser"))
  assert.ok(layoutCss.includes('background: var(--surface-strong)'))
  assert.ok(css.includes(":root[data-visual-preset='atelier'] .shortcut-card::before"))
  assert.ok(layoutCss.includes(":root[data-visual-preset='atelier'] .home-layout-grid > .home-widget.widget-hero .hero-card .clock-display"))
  assert.ok(layoutCss.includes('position: static; inset: auto; transform: none'))
  assert.ok(css.includes(":root[data-visual-preset='atelier'] .search-panel"))
  assert.ok(css.includes("data-visual-preset='atelier'] .home-layout-grid > .home-widget.widget-hero"))
  assert.ok(visualPreferences.includes("'atelier'"))
  assert.ok(visualPreferences.includes("'observatory'"))
  assert.ok(settings.includes('四款主题共用半透明玻璃材质'))
  assert.ok(settings.includes('activeVisualPresets'))
  assert.doesNotMatch(settings, /legacyVisualPresets|兼容旧主题/)
  assert.ok(layoutCss.includes('.visual-primary-grid'))
  assert.match(layoutCss, /\.home-layout-grid > \.home-widget\.widget-hero\s*\{[^}]*max-width:\s*none;[^}]*justify-self:\s*stretch;/s)
  assert.match(layoutCss, /\.home-layout-grid > \.home-widget\.widget-weather\s*\{[^}]*max-width:\s*none;[^}]*justify-self:\s*stretch;/s)
  for (const preset of ['observatory', 'atelier']) {
    assert.ok(layoutCss.includes(`:root[data-visual-preset='${preset}'] .home-layout-grid > .home-widget.widget-hero {\n  width: 100%; max-width: none; min-height: 132px; justify-self: stretch;`))
    assert.ok(layoutCss.includes(`:root[data-visual-preset='${preset}'] .home-layout-grid > .home-widget.widget-weather {\n  width: 100%; max-width: none; min-height: 132px; justify-self: stretch;`))
  }
  assert.doesNotMatch(layoutCss, /widget-(?:hero|weather)[^}]*max-width:\s*(?:500|520|320)px/)
  assert.doesNotMatch(layoutCss, /min-height:\s*(?:176|208|218)px/)
  assert.match(layoutCss, /\.shortcut-card\s*\{\s*min-height:\s*50px/)
  assert.match(layoutCss, /background: linear-gradient\(145deg, rgba\(255,255,255,\.075\)/)
})


test('four new primary themes have independent animated atmospheres and preserve wallpapers', () => {
  for (const preset of ['nebula', 'abyss', 'ember', 'moonlit']) {
    assert.ok(css.includes(`data-visual-preset='${preset}']:not([data-wallpaper='true']) .ambient-backdrop::before`))
    assert.ok(css.includes(`preset-art-${preset}`))
  }
  for (const animation of ['nebula-drift', 'abyss-current', 'ember-drift', 'moon-mist']) assert.ok(css.includes(`@keyframes ${animation}`))
  assert.match(css, /data-motion='subtle'.*data-visual-preset='moonlit'/s)
  assert.match(css, /data-motion='off'.*data-visual-preset='moonlit'/s)
  assert.match(css, /data-wallpaper='true'.*--wallpaper-image/s)
})

test('one shared glass material layer loads after theme and layout styles', async () => {
  const mainEntry = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8')
  const material = await readFile(new URL('../src/styles/visual-materials.css', import.meta.url), 'utf8')
  assert.ok(mainEntry.indexOf("./styles/main.css") < mainEntry.indexOf("./styles/layout-system.css"))
  assert.ok(mainEntry.indexOf("./styles/layout-system.css") < mainEntry.indexOf("./styles/visual-materials.css"))
  for (const token of ['--alaxee-glass-surface:', '--alaxee-glass-border:', '--alaxee-glass-shadow:', '--alaxee-glass-blur:']) {
    assert.ok(material.includes(token), `shared material token missing: ${token}`)
  }
  for (const surface of [
    '.glass-panel', '.content-card', '.hero-card', '.weather-card',
    '.search-panel', '.shortcut-section', '.shortcut-card',
    '.workspace-teaser', '.workspace-stat', '.bookmark-managed-item',
    '.todo-panel', '.notes-panel', '.account-panel', '.settings-actions',
    '.note-item', '.todo-row', '.workspace-focus-item',
    '.workspace-favorites-strip', '.visual-preset-card',
  ]) {
    assert.ok(material.includes(surface), `surface is outside shared material contract: ${surface}`)
  }
  assert.ok(material.includes(":root[data-theme='light']"))
  assert.doesNotMatch(material, /data-visual-preset/)
  assert.match(material, /backdrop-filter: var\(--alaxee-glass-blur\)/)
})
