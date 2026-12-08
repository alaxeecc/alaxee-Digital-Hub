import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const read = (path) => readFileSync(resolve(root, path), 'utf8')

test('ALAXEE logo gives XEE the primary visual emphasis', () => {
  const logo = read('src/components/AlaxeeLogo.vue')
  assert.match(logo, /alaxee-logo__ala">ALA/)
  assert.match(logo, /alaxee-logo__xee">XEE/)
  // 品牌色改为 alaxee-kit 的曦光渐变（玫瑰→蜜桃→晨金），不再是旧的金/紫/青
  assert.match(logo, /--ax-grad-dawn/)
  assert.match(logo, /aria-label="ALAXEE"/)
  // 已废弃的 "START" 后缀不得再出现在模板与样式中（注释里的历史说明不算）
  const markup = logo.slice(logo.indexOf('<template>'))
  assert.doesNotMatch(markup, /alaxee-logo__start/)
  assert.doesNotMatch(markup, /START/)
})

test('global navigation, auth screens and startup use the shared logo', () => {
  const app = read('src/App.vue')
  const auth = read('src/pages/AuthPage.vue')
  assert.match(app, /import AlaxeeLogo from '.\/components\/AlaxeeLogo\.vue'/)
  assert.match(app, /<AlaxeeLogo \/>/)
  assert.match(app, /<AlaxeeLogo size="large" mark-only \/>/)
  assert.match(auth, /import AlaxeeLogo from '..\/components\/AlaxeeLogo\.vue'/)
  assert.match(auth, /<AlaxeeLogo size="large" \/>/)
  assert.doesNotMatch(app, /class="brand-mark"/)
  assert.doesNotMatch(auth, /class="brand-mark/)
})

test('browser tab favicon and PWA icons come from alaxee-kit', () => {
  const html = read('index.html')
  // 图标由 alaxee-ui.js 按时段替换（data-ax-icon），并提供减少动态效果时的静止版
  assert.match(html, /data-ax-icon="\/kit\/brand\/icons\/animated\/"/)
  assert.match(html, /data-ax-icon-size="small"/)
  assert.match(html, /rel="manifest" href="\/site.webmanifest"/)
  assert.match(html, /rel="apple-touch-icon" href="\/apple-touch-icon.png"/)

  // favicon 是 kit 的棱镜四角星（四角星 path + 曦光天空渐变），不是旧的 X 形
  const icon = read('public/favicon.svg')
  assert.match(icon, /id="sp"/)
  assert.match(icon, /skyDawn/)

  // token 与字体子集必须在 <head> 里
  assert.match(html, /\/kit\/tokens\/tokens\.css/)
  assert.match(html, /\/kit\/fonts\/fonts\.css/)
})
