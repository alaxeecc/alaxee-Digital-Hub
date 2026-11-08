import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getPreviewSupabaseBuildOverrides,
  getPreviewSupabaseDiagnostics,
  sha256Hex,
} from '../scripts/preview-supabase-diagnostics.mjs'

const previewKey = 'sb_publishable_test_value'
const targetPreviewEnvironment = (overrides = {}) => ({
  CF_PAGES: '1',
  CF_PAGES_BRANCH: 'fix/supabase-migration-baseline-retry',
  VITE_SUPABASE_URL: 'https://xcvxpallbauhpgigyxeh.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_previous_preview_key',
  ...overrides,
})
const singaporeKeySha256 = '4d2ab568f16411d7d41907708d27ba25eab4402663b50a659c6e68be94d00bbe'

test('SHA-256 helper matches the standard known vector', () => {
  assert.equal(
    sha256Hex('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  )
})

test('only the exact target Cloudflare Preview branch receives Singapore build overrides', () => {
  const overrides = getPreviewSupabaseBuildOverrides(targetPreviewEnvironment())

  assert.equal(overrides?.VITE_SUPABASE_URL, 'https://kystcwxlqqzgjbdhdmap.supabase.co')
  assert.equal(sha256Hex(overrides?.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''), singaporeKeySha256)

  assert.equal(getPreviewSupabaseBuildOverrides(targetPreviewEnvironment({
    CF_PAGES: '0',
  })), null)
  assert.equal(getPreviewSupabaseBuildOverrides(targetPreviewEnvironment({
    CF_PAGES_BRANCH: 'main',
  })), null)
  assert.equal(getPreviewSupabaseBuildOverrides(targetPreviewEnvironment({
    CF_PAGES_BRANCH: 'another-preview-branch',
  })), null)
  assert.equal(getPreviewSupabaseBuildOverrides(targetPreviewEnvironment({
    CF_PAGES_BRANCH: 'fix/supabase-migration-baseline-retry ',
  })), null)
  assert.equal(getPreviewSupabaseBuildOverrides({
    CF_PAGES_BRANCH: 'fix/supabase-migration-baseline-retry',
  }), null)
})

test('non-target Preview builds preserve the original environment without mutation', () => {
  const environment = targetPreviewEnvironment({
    CF_PAGES_BRANCH: 'another-preview-branch',
  })
  const before = { ...environment }

  assert.equal(getPreviewSupabaseBuildOverrides(environment), null)
  assert.deepEqual(environment, before)
  assert.equal(environment.VITE_SUPABASE_URL, 'https://xcvxpallbauhpgigyxeh.supabase.co')
  assert.equal(environment.VITE_SUPABASE_PUBLISHABLE_KEY, 'sb_publishable_previous_preview_key')
})

test('Preview diagnostics report the effective Singapore build configuration', () => {
  const environment = targetPreviewEnvironment()
  const overrides = getPreviewSupabaseBuildOverrides(environment)
  const diagnostics = getPreviewSupabaseDiagnostics({
    ...environment,
    ...overrides,
  })

  assert.deepEqual(diagnostics, {
    keyStatus: 'match',
    hostname: 'kystcwxlqqzgjbdhdmap.supabase.co',
  })
  assert.deepEqual(Object.keys(diagnostics).sort(), ['hostname', 'keyStatus'])
  assert.equal(JSON.stringify(diagnostics).includes(overrides.VITE_SUPABASE_PUBLISHABLE_KEY), false)
  assert.equal(JSON.stringify(diagnostics).includes(singaporeKeySha256), false)
})

test('diagnostics report a matching test key without exposing key material or its digest', () => {
  const expectedHash = sha256Hex(previewKey)
  const diagnostics = getPreviewSupabaseDiagnostics({
    ...targetPreviewEnvironment(),
    VITE_SUPABASE_URL: 'https://kystcwxlqqzgjbdhdmap.supabase.co',
    VITE_SUPABASE_PUBLISHABLE_KEY: previewKey,
  }, expectedHash)

  assert.deepEqual(diagnostics, {
    keyStatus: 'match',
    hostname: 'kystcwxlqqzgjbdhdmap.supabase.co',
  })
  assert.deepEqual(Object.keys(diagnostics).sort(), ['hostname', 'keyStatus'])
  assert.equal(JSON.stringify(diagnostics).includes(previewKey), false)
  assert.equal(JSON.stringify(diagnostics).includes(expectedHash), false)
})

test('a key from another project is reported as mismatch without exposing key material', () => {
  const diagnostics = getPreviewSupabaseDiagnostics({
    ...targetPreviewEnvironment(),
    VITE_SUPABASE_URL: 'https://kystcwxlqqzgjbdhdmap.supabase.co',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_other_project',
  })
  assert.deepEqual(diagnostics, {
    keyStatus: 'mismatch',
    hostname: 'kystcwxlqqzgjbdhdmap.supabase.co',
  })
  assert.equal(JSON.stringify(diagnostics).includes('sb_publishable_'), false)
})

test('missing URL or publishable key is reported as missing', () => {
  assert.deepEqual(
    getPreviewSupabaseDiagnostics({
      ...targetPreviewEnvironment(),
      VITE_SUPABASE_PUBLISHABLE_KEY: '',
    }),
    { keyStatus: 'missing', hostname: 'xcvxpallbauhpgigyxeh.supabase.co' },
  )
  assert.deepEqual(
    getPreviewSupabaseDiagnostics({
      ...targetPreviewEnvironment(),
      VITE_SUPABASE_URL: '',
    }),
    { keyStatus: 'missing', hostname: 'missing' },
  )
  assert.deepEqual(
    getPreviewSupabaseDiagnostics({
      ...targetPreviewEnvironment(),
      VITE_SUPABASE_URL: 'not-a-url',
    }),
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
