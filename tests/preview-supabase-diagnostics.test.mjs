import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getPreviewSupabaseDiagnostics,
  sha256Hex,
} from '../scripts/preview-supabase-diagnostics.mjs'

const previewKey = 'sb_publishable_test_value'
const previewEnvironment = (overrides = {}) => ({
  CF_PAGES: '1',
  CF_PAGES_BRANCH: 'fix/supabase-migration-baseline',
  VITE_SUPABASE_URL: 'https://kystcwxlqqzgjbdhdmap.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: previewKey,
  ...overrides,
})

test('SHA-256 helper matches the standard known vector', () => {
  assert.equal(
    sha256Hex('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  )
})

test('Preview diagnostics report a matching key without exposing key material or its digest', () => {
  const expectedHash = sha256Hex(previewKey)
  const diagnostics = getPreviewSupabaseDiagnostics(previewEnvironment(), expectedHash)

  assert.deepEqual(diagnostics, {
    keyStatus: 'match',
    hostname: 'kystcwxlqqzgjbdhdmap.supabase.co',
  })
  assert.deepEqual(Object.keys(diagnostics).sort(), ['hostname', 'keyStatus'])
  assert.equal(JSON.stringify(diagnostics).includes(previewKey), false)
  assert.equal(JSON.stringify(diagnostics).includes(expectedHash), false)
})

test('a key from another project is reported as mismatch without exposing key material', () => {
  const diagnostics = getPreviewSupabaseDiagnostics(previewEnvironment({
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_other_project',
  }))
  assert.deepEqual(diagnostics, {
    keyStatus: 'mismatch',
    hostname: 'kystcwxlqqzgjbdhdmap.supabase.co',
  })
  assert.equal(JSON.stringify(diagnostics).includes('sb_publishable_'), false)
})

test('missing URL or publishable key is reported as missing', () => {
  assert.deepEqual(
    getPreviewSupabaseDiagnostics(previewEnvironment({ VITE_SUPABASE_PUBLISHABLE_KEY: '' })),
    { keyStatus: 'missing', hostname: 'kystcwxlqqzgjbdhdmap.supabase.co' },
  )
  assert.deepEqual(
    getPreviewSupabaseDiagnostics(previewEnvironment({ VITE_SUPABASE_URL: '' })),
    { keyStatus: 'missing', hostname: 'missing' },
  )
  assert.deepEqual(
    getPreviewSupabaseDiagnostics(previewEnvironment({ VITE_SUPABASE_URL: 'not-a-url' })),
    { keyStatus: 'missing', hostname: 'missing' },
  )
})

test('diagnostics are disabled outside Cloudflare Pages without reading Vite variables', () => {
  const environment = {
    CF_PAGES: '0',
    CF_PAGES_BRANCH: 'feature',
    get VITE_SUPABASE_URL() {
      assert.fail('local builds must not read the Vite URL')
    },
    get VITE_SUPABASE_PUBLISHABLE_KEY() {
      assert.fail('local builds must not read the publishable key')
    },
  }
  assert.equal(getPreviewSupabaseDiagnostics(environment), null)
})

test('diagnostics are disabled for the main branch without reading Vite variables', () => {
  const environment = {
    CF_PAGES: '1',
    CF_PAGES_BRANCH: 'main',
    get VITE_SUPABASE_URL() {
      assert.fail('main builds must not read the Vite URL')
    },
    get VITE_SUPABASE_PUBLISHABLE_KEY() {
      assert.fail('main builds must not read the publishable key')
    },
  }
  assert.equal(getPreviewSupabaseDiagnostics(environment), null)
})

test('diagnostics are disabled when Cloudflare branch identity is unavailable', () => {
  assert.equal(getPreviewSupabaseDiagnostics({ CF_PAGES: '1' }), null)
  assert.equal(getPreviewSupabaseDiagnostics({
    CF_PAGES: '1',
    CF_PAGES_BRANCH: '   ',
  }), null)
})
