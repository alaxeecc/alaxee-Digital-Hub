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
  assert.match(logo, /linear-gradient\(105deg, #F5C47C 0%, #DDA4E9 53%, #75D9F0 100%\)/)
  assert.match(logo, /aria-label="ALAXEE Start"/)
  assert.match(logo, /alaxee-logo__symbol/)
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

test('browser tab favicon uses the XEE mark', () => {
  const html = read('index.html')
  const icon = read('public/favicon.svg')
  assert.match(html, /rel="icon" type="image\/svg\+xml" href="\/favicon\.svg"/)
  assert.match(icon, /linearGradient id="xee"/)
  assert.match(icon, /stroke="url\(#xee\)"/)
})
