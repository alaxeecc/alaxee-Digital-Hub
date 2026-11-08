import assert from 'node:assert/strict'
import test from 'node:test'

import {
  assertExpectedSupabaseOrigin,
  extractJavaScriptAssets,
  extractJavaScriptImports,
  extractSupabaseOrigins,
  isImmutablePagesPreviewUrl,
  verifyPreviewSupabaseTarget,
} from '../scripts/verify-preview-supabase-target.mjs'

const expectedRef = 'kystcwxlqqzgjbdhdmap'
const expectedOrigin = 'https://' + expectedRef + '.supabase.co'
const expectedSha = 'a'.repeat(40)
const previewUrl = 'https://8d8d811b.alaxee-start.pages.dev'


test('accepts the dedicated QA Pages project immutable deployment URL', () => {
  assert.equal(
    isImmutablePagesPreviewUrl('https://a1b2c3d4.alaxee-start-qa.pages.dev', 'alaxee-start-qa'),
    true,
  )
  assert.equal(
    isImmutablePagesPreviewUrl('https://qa-pr-23.alaxee-start-qa.pages.dev', 'alaxee-start-qa'),
    false,
  )
  assert.equal(
    isImmutablePagesPreviewUrl('https://a1b2c3d4.alaxee-start.pages.dev', 'alaxee-start-qa'),
    false,
  )
})

test('extracts Vite module scripts and modulepreload assets', () => {
  const html = [
    '<link rel="modulepreload" crossorigin href="/assets/vendor-abc.js">',
    '<script type="module" src="/assets/index-def.js"></script>',
    '<script src="/ignored/legacy.js"></script>',
  ].join('')
  assert.deepEqual(
    extractJavaScriptAssets(html).sort(),
    ['/assets/index-def.js', '/assets/vendor-abc.js'],
  )
})

test('discovers static, side-effect and dynamic module imports', () => {
  const source = [
    'import { createClient } from "./supabase-client.js";',
    'import "./polyfill.js";',
    'const loadWidget = () => import("../widgets/widget-host.js");',
    'import("https://remote.example/widget.js");',
  ].join('\n')
  assert.deepEqual(
    extractJavaScriptImports(source).sort(),
    ['../widgets/widget-host.js', './polyfill.js', './supabase-client.js', 'https://remote.example/widget.js'].sort(),
  )
})

test('ignores import-like text inside strings and comments', () => {
  const source = [
    `const warning = "Add \`import '@supabase/supabase-js/tracing'\` at entry";`,
    `const example = "import('./not-a-real-module.js')";`,
    `// import './line-comment.js'`,
    `/* import('./block-comment.js') */`,
  ].join('\n')
  assert.deepEqual(extractJavaScriptImports(source), [])
})

test('does not mistake a hostname prefix for the exact Supabase origin', () => {
  const spoofed = extractSupabaseOrigins('const url = "' + expectedOrigin + '.attacker.example";')
  assert.throws(
    () => assertExpectedSupabaseOrigin(spoofed, expectedRef),
    /does not contain the approved Supabase host/,
  )
})

test('accepts only the exact approved host and the inert application placeholder', () => {
  assert.equal(
    assertExpectedSupabaseOrigin([expectedOrigin, 'https://placeholder.supabase.co'], expectedRef),
    expectedOrigin,
  )
})

test('rejects an additional Supabase project origin', () => {
  assert.throws(
    () => assertExpectedSupabaseOrigin([expectedOrigin, 'https://xcvxpallbauhpgigyxeh.supabase.co'], expectedRef),
    /unapproved Supabase host/,
  )
})

test('verifies the build marker and recursively scans same-origin JavaScript modules', async () => {
  const requests = []
  const fetchImpl = async (url, options) => {
    requests.push({ url: String(url), redirect: options.redirect })
    const body = String(url).includes('/assets/index.js')
      ? 'const supabaseUrl = "' + expectedOrigin + '"; import("./nested.js");'
      : String(url).includes('/assets/nested.js')
        ? 'const placeholder = "https://placeholder.supabase.co";'
        : '<meta name="alaxee-build-sha" content="' + expectedSha + '"><script type="module" src="/assets/index.js"></script>'
    return { ok: true, url: String(url), text: async () => body }
  }

  const result = await verifyPreviewSupabaseTarget({
    previewUrl,
    expectedSha,
    expectedProjectRef: expectedRef,
    fetchImpl,
  })
  assert.equal(result.supabaseOrigin, expectedOrigin)
  assert.equal(result.javascriptAssetsInspected, 2)
  assert.ok(requests.every((request) => request.redirect === 'error'))
})

test('rejects a cross-origin module import before credentials can be injected', async () => {
  const fetchImpl = async (url) => ({
    ok: true,
    url: String(url),
    text: async () => String(url).includes('/assets/index.js')
      ? 'import("https://evil.example/remote.js");'
      : '<meta name="alaxee-build-sha" content="' + expectedSha + '"><script type="module" src="/assets/index.js"></script>',
  })
  await assert.rejects(
    verifyPreviewSupabaseTarget({ previewUrl, expectedSha, expectedProjectRef: expectedRef, fetchImpl }),
    /non-local module import/,
  )
})

test('rejects an unexpected final response origin caused by redirect', async () => {
  const fetchImpl = async (url) => ({
    ok: true,
    url: String(url).includes('assets/index.js') ? 'https://redirect.attacker.example/assets/index.js' : String(url),
    text: async () => '<meta name="alaxee-build-sha" content="' + expectedSha + '"><script type="module" src="/assets/index.js"></script>',
  })
  await assert.rejects(
    verifyPreviewSupabaseTarget({ previewUrl, expectedSha, expectedProjectRef: expectedRef, fetchImpl }),
    /redirected outside/,
  )
})
