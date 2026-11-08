import assert from 'node:assert/strict'
import test from 'node:test'

import {
  assertExpectedPublishableKey,
  assertExpectedSupabaseOrigin,
  extractJavaScriptAssets,
  extractJavaScriptImports,
  extractSupabaseOrigins,
  isImmutablePagesPreviewUrl,
  isLocalQaPreviewUrl,
  verifyPreviewSupabaseTarget,
} from '../scripts/verify-preview-supabase-target.mjs'

const expectedRef = 'kystcwxlqqzgjbdhdmap'
const expectedOrigin = 'https://' + expectedRef + '.supabase.co'
const expectedSha = 'a'.repeat(40)
const pagesPreviewUrl = 'https://8d8d811b.alaxee-start.pages.dev'
const localPreviewUrl = 'http://127.0.0.1:4173'

test('accepts only the exact loopback Vite Preview endpoint', () => {
  assert.equal(isLocalQaPreviewUrl(localPreviewUrl), true)
  assert.equal(isLocalQaPreviewUrl('http://localhost:4173'), false)
  assert.equal(isLocalQaPreviewUrl('http://127.0.0.1:4174'), false)
  assert.equal(isLocalQaPreviewUrl('https://127.0.0.1:4173'), false)
  assert.equal(isLocalQaPreviewUrl('http://0.0.0.0:4173'), false)
  assert.equal(isLocalQaPreviewUrl('http://127.0.0.1:4173/other'), false)
  assert.equal(isLocalQaPreviewUrl('http://127.0.0.1:4173/?redirect=1'), false)
})

test('accepts only an immutable HTTPS Pages deployment for the selected project', () => {
  assert.equal(isImmutablePagesPreviewUrl(pagesPreviewUrl, 'alaxee-start'), true)
  assert.equal(isImmutablePagesPreviewUrl('https://qa-pr-23.alaxee-start.pages.dev', 'alaxee-start'), false)
  assert.equal(isImmutablePagesPreviewUrl('https://8d8d811b.other-project.pages.dev', 'alaxee-start'), false)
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
    "const warning = \"Add import '@supabase/supabase-js/tracing' at entry\";",
    "const example = \"import('./not-a-real-module.js')\";",
    "// import './line-comment.js'",
    "/* import('./block-comment.js') */",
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

test('verifies a loopback Preview build marker and recursively scans same-origin modules', async () => {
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
    previewUrl: localPreviewUrl,
    expectedSha,
    expectedProjectRef: expectedRef,
    allowLocalPreview: true,
    fetchImpl,
  })
  assert.equal(result.previewOrigin, localPreviewUrl)
  assert.equal(result.supabaseOrigin, expectedOrigin)
  assert.equal(result.javascriptAssetsInspected, 2)
  assert.ok(requests.every((request) => request.redirect === 'error'))
})

test('local QA mode refuses public Pages URLs', async () => {
  await assert.rejects(
    verifyPreviewSupabaseTarget({
      previewUrl: pagesPreviewUrl,
      expectedSha,
      expectedProjectRef: expectedRef,
      allowLocalPreview: true,
      fetchImpl: async () => { throw new Error('Fetch must not be reached.') },
    }),
    /Local QA mode accepts only/,
  )
})

test('refuses loopback Preview unless explicitly enabled', async () => {
  await assert.rejects(
    verifyPreviewSupabaseTarget({
      previewUrl: localPreviewUrl,
      expectedSha,
      expectedProjectRef: expectedRef,
      fetchImpl: async () => { throw new Error('Fetch must not be reached.') },
    }),
    /immutable HTTPS deployment/,
  )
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
    verifyPreviewSupabaseTarget({
      previewUrl: pagesPreviewUrl,
      expectedSha,
      expectedProjectRef: expectedRef,
      fetchImpl,
    }),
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
    verifyPreviewSupabaseTarget({
      previewUrl: pagesPreviewUrl,
      expectedSha,
      expectedProjectRef: expectedRef,
      fetchImpl,
    }),
    /redirected outside/,
  )
})

test('accepts only the expected public Publishable key and returns its fingerprint', () => {
  const key = 'sb_publishable_test_123'
  const fingerprint = assertExpectedPublishableKey(['const key = "' + key + '";'], key)
  assert.match(fingerprint, /^[0-9a-f]{64}$/)
  assert.throws(
    () => assertExpectedPublishableKey(['const key = "sb_publishable_other_456";'], key),
    /does not contain the expected Publishable key/,
  )
  assert.throws(
    () => assertExpectedPublishableKey(['const a = "' + key + '"; const b = "sb_publishable_other_456";'], key),
    /unexpected Publishable key/,
  )
})


test('verifies the immutable Preview SHA, Singapore host, key and diagnostics together', async () => {
  const key = 'sb_publishable_expected_123'
  const fetchImpl = async (url) => ({
    ok: true,
    url: String(url),
    text: async () => String(url).includes('/assets/index.js')
      ? 'const supabaseUrl = "' + expectedOrigin + '"; const publishableKey = "' + key + '";'
      : [
        '<meta name="alaxee-build-sha" content="' + expectedSha + '">',
        '<meta name="alaxee-supabase-preview-key-status" content="match">',
        '<meta name="alaxee-supabase-preview-hostname" content="' + new URL(expectedOrigin).hostname + '">',
        '<script type="module" src="/assets/index.js"></script>',
      ].join(''),
  })

  const result = await verifyPreviewSupabaseTarget({
    previewUrl: pagesPreviewUrl,
    expectedSha,
    expectedProjectRef: expectedRef,
    expectedPublishableKey: key,
    requirePreviewDiagnostics: true,
    fetchImpl,
  })

  assert.equal(result.buildSha, expectedSha)
  assert.equal(result.supabaseOrigin, expectedOrigin)
  assert.equal(result.javascriptAssetsInspected, 1)
  assert.match(result.keyFingerprint, /^[0-9a-f]{64}$/)
})

test('rejects immutable Preview diagnostic metadata that points to another project', async () => {
  const key = 'sb_publishable_expected_123'
  const fetchImpl = async (url) => ({
    ok: true,
    url: String(url),
    text: async () => String(url).includes('/assets/index.js')
      ? 'const supabaseUrl = "' + expectedOrigin + '"; const publishableKey = "' + key + '";'
      : [
        '<meta name="alaxee-build-sha" content="' + expectedSha + '">',
        '<meta name="alaxee-supabase-preview-key-status" content="match">',
        '<meta name="alaxee-supabase-preview-hostname" content="xcvxpallbauhpgigyxeh.supabase.co">',
        '<script type="module" src="/assets/index.js"></script>',
      ].join(''),
  })

  await assert.rejects(
    verifyPreviewSupabaseTarget({
      previewUrl: pagesPreviewUrl,
      expectedSha,
      expectedProjectRef: expectedRef,
      expectedPublishableKey: key,
      requirePreviewDiagnostics: true,
      fetchImpl,
    }),
    /diagnostic metadata does not match/,
  )
})
