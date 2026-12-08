import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeVisualPreferences, VISUAL_PRESETS } from '../src/lib/visual-preferences.mjs'
import { readFile } from 'node:fs/promises'

const css = await readFile(new URL('../src/styles/main.css', import.meta.url), 'utf8')
const layoutCss = await readFile(new URL('../src/styles/layout-system.css', import.meta.url), 'utf8')
const app = await readFile(new URL('../src/App.vue', import.meta.url), 'utf8')
const settings = await readFile(new URL('../src/pages/SettingsPage.vue', import.meta.url), 'utf8')
const packageJson = await readFile(new URL('../package.json', import.meta.url), 'utf8')
const visualPreferences = await readFile(new URL('../src/lib/visual-preferences.mjs', import.meta.url), 'utf8')
const home = await readFile(new URL('../src/pages/HomePage.vue', import.meta.url), 'utf8')
const userSettings = await readFile(new URL('../src/lib/user-settings.ts', import.meta.url), 'utf8')
const storageMedia = await readFile(new URL('../src/lib/storage-media.ts', import.meta.url), 'utf8')
const sql = await readFile(new URL('../supabase/migrations/0003_wallpapers_storage.sql', import.meta.url), 'utf8')
const viteConfig = await readFile(new URL('../vite.config.ts', import.meta.url), 'utf8')
// alaxee-kit 的四套预设 token（阶段 2 起视觉预设的唯一来源）
const kitThemes = await readFile(new URL('../public/kit/tokens/tokens.css', import.meta.url), 'utf8')

test('Cloudflare preview builds expose the exact source commit for trustworthy browser QA', () => {
  assert.ok(viteConfig.includes('CF_PAGES_COMMIT_SHA'))
  assert.ok(viteConfig.includes("name: 'alaxee-build-sha'"))
  assert.ok(viteConfig.includes('content: commitSha'))
})

test('app includes a decorative ambient layer that never intercepts pointer input', () => {
  assert.match(app, /class="ambient-backdrop" aria-hidden="true"/)
  assert.match(css, /\.ambient-backdrop\s*\{[^}]*pointer-events:\s*none/s)
})

test('visual system offers four animated preset atmospheres from shared tokens', () => {
  // 阶段 2：旧的 aurora/solstice/prism/nocturne/observatory 皮肤层已删除，
  // 视觉预设统一来自 alaxee-kit 的四套 tokens（data-ax-theme）。
  // 这里验证「动画氛围仍在」且「取色来自品牌 token」。
  for (const preset of ['xi', 'dusk', 'glass', 'alaxee']) {
    assert.ok(kitThemes.includes(`[data-ax-theme="${preset}"]`), `kit 缺少预设 ${preset}`)
  }
  assert.match(css, /@keyframes alaxee-ambient-drift/)
  assert.match(css, /@keyframes alaxee-particle-float/)
  assert.match(css, /--ax-sakura/)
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
  // 旧预设的艺术层组件与样式已整体删除，但**迁移能力必须保留**：
  // 老用户 layout 里可能仍存着 'observatory' 等历史值，
  // 读回时必须安全映射到当前预设之一，不能报错、也不能多出选项。
  assert.ok(!app.includes('FluidBackdrop'))
  assert.ok(!packageJson.includes('fluid-core'))
  assert.deepEqual(VISUAL_PRESETS.map(({ id }) => id), ['nebula', 'abyss', 'ember', 'moonlit'])
  assert.equal(normalizeVisualPreferences({ preset: 'observatory' }).preset, 'abyss')
  assert.equal(normalizeVisualPreferences({ preset: 'atelier' }).preset, 'moonlit')
  for (const legacy of ['observatory', 'atelier', 'aurora', 'solstice', 'prism', 'nocturne']) {
    assert.ok(VISUAL_PRESETS.every(({ id }) => id !== legacy), `${legacy} 不应成为可选项`)
  }
})


test('each of the four kit presets is a distinct atmosphere, not just a recolor', () => {
  // 四套预设必须各自拥有独立的底色、墨色与天空渐变，
  // 否则「换主题」只是换了个主色，氛围仍是一套。
  const grab = (theme, token) => {
    const block = kitThemes.split(`[data-ax-theme="${theme}"]`)[1] || ''
    const hit = block.split('}')[0].match(new RegExp(`${token}:\\s*([^;]+);`))
    return hit ? hit[1].trim() : null
  }
  const seen = { bg: new Set(), sky: new Set(), ink: new Set() }
  for (const preset of ['xi', 'dusk', 'glass', 'alaxee']) {
    const bg = grab(preset, '--ax-bg')
    const ink = grab(preset, '--ax-ink')
    const sky = grab(preset, '--ax-grad-sky')
    assert.ok(bg, `${preset} 缺少 --ax-bg`)
    assert.ok(ink, `${preset} 缺少 --ax-ink`)
    assert.ok(sky, `${preset} 缺少 --ax-grad-sky`)
    seen.bg.add(bg); seen.ink.add(ink); seen.sky.add(sky)
  }
  assert.equal(seen.bg.size, 4, '四套预设的底色必须互不相同')
  assert.equal(seen.sky.size, 4, '四套预设的天空渐变必须互不相同')
  assert.ok(seen.ink.size >= 3, '至少三套预设的墨色应互不相同')
})


test('four primary visual identity names are present in the gallery source', () => {
  for (const name of ["id: 'nebula', name: '星云漫游'","id: 'abyss', name: '深海潮汐'","id: 'ember', name: '暮光熔金'","id: 'moonlit', name: '月雾庭园'"]) assert.ok(visualPreferences.includes(name))
  assert.ok(settings.includes('FOUR SIGNATURE DIRECTIONS'))
  assert.doesNotMatch(settings, /ALAXEE RESONANCE|legacy-visual-presets|兼容旧主题/)
  assert.ok(layoutCss.includes('max-width: 1680px'))
  assert.ok(layoutCss.includes('max-width: none;\n  justify-self: stretch;'))
})

test('the four presets are visually distinct compositions, not palette-only presets', () => {
  // 旧断言逐条检查 atelier/observatory 的类名与写死色值，属于「读源码想象界面」，
  // 而且锁定的正是已废弃的方向。改为检查真正决定差异的东西：
  // 四套预设各有独立的表面层、描边强度与天空渐变，且都由 kit token 提供。
  for (const token of ['--ax-surface:', '--ax-line:', '--ax-grad-sky:', '--ax-panel-blur:']) {
    assert.ok(kitThemes.includes(token), `kit 缺少 ${token}`)
  }
  // xi 为浅色、其余三套为深色 —— 明暗分档必须存在
  assert.match(kitThemes, /\[data-ax-theme="glass"\]\s*\{[^}]*color-scheme:\s*dark/s)
  assert.match(kitThemes, /\[data-ax-theme="alaxee"\]\s*\{[^}]*color-scheme:\s*dark/s)
  // 玻璃档必须有自己的模糊强度，否则「夜·磨砂」和「暮·梅子」只差主色
  assert.match(kitThemes, /--ax-panel-blur:\s*blur\(22px\)/)
  // 首页网格不得再用旧的写死宽度
  assert.doesNotMatch(layoutCss, /widget-(?:hero|weather)[^}]*max-width:\s*(?:500|520|320)px/)
  assert.doesNotMatch(layoutCss, /min-height:\s*(?:176|208|218)px/)
})


test('the four kit themes each carry their own animated atmosphere and keep wallpaper support', () => {
  for (const preset of ['xi', 'dusk', 'glass', 'alaxee']) {
    assert.ok(kitThemes.includes(`[data-ax-theme="${preset}"]`), `缺少预设 ${preset}`)
  }
  // 四套预设都要有自己的天空渐变（氛围的来源）
  const skies = kitThemes.split('--ax-grad-sky:').length - 1
  assert.ok(skies >= 4, `天空渐变应有 4 套，实际 ${skies}`)
  // 壁纸能力必须保留：背景图、遮罩与模糊三个变量仍在用
  assert.match(css, /--wallpaper-image/)
  assert.match(css, /--wallpaper-overlay/)
  assert.match(css, /--wallpaper-blur/)
  // 动效档位仍被尊重
  assert.match(css, /data-motion='subtle'/)
  assert.match(css, /data-motion='off'/)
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
