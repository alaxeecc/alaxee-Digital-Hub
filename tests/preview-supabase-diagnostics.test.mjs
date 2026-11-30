import test from 'node:test'
import assert from 'node:assert/strict'
import { getPreviewSupabaseDiagnostics } from '../scripts/preview-supabase-diagnostics.mjs'

const targetPreviewEnvironment = (overrides = {}) => ({
  CF_PAGES: '1',
  CF_PAGES_BRANCH: 'fix/supabase-migration-baseline-retry',
  VITE_SUPABASE_URL: 'https://kystcwxlqqzgjbdhdmap.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_preview_key_from_pages_environment',
  ...overrides,
})

test('diagnostics describe the raw configured Preview URL and key without exposing either value', () => {
  const environment = targetPreviewEnvironment()
  const diagnostics = getPreviewSupabaseDiagnostics(environment)

  assert.deepEqual(diagnostics, {
    keyStatus: 'configured',
    hostname: 'kystcwxlqqzgjbdhdmap.supabase.co',
  })
  assert.deepEqual(Object.keys(diagnostics).sort(), ['hostname', 'keyStatus'])
  assert.equal(JSON.stringify(diagnostics).includes(environment.VITE_SUPABASE_PUBLISHABLE_KEY), false)
  assert.equal(JSON.stringify(diagnostics).includes(environment.VITE_SUPABASE_URL), false)
})

test('diagnostics inspect any non-main Pages Preview without overriding its inputs', () => {
  const environment = targetPreviewEnvironment({
    CF_PAGES_BRANCH: 'another-preview-branch',
    VITE_SUPABASE_URL: 'https://another-project.supabase.co',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_other_preview_key',
  })
  const before = { ...environment }

  assert.deepEqual(getPreviewSupabaseDiagnostics(environment), {
    keyStatus: 'configured',
    hostname: 'another-project.supabase.co',
  })
  assert.deepEqual(environment, before)
})

test('reports missing values without disclosing configured values', () => {
  assert.deepEqual(
    getPreviewSupabaseDiagnostics(targetPreviewEnvironment({
      VITE_SUPABASE_PUBLISHABLE_KEY: '',
    })),
    { keyStatus: 'missing', hostname: 'kystcwxlqqzgjbdhdmap.supabase.co' },
  )
  assert.deepEqual(
    getPreviewSupabaseDiagnostics(targetPreviewEnvironment({
      VITE_SUPABASE_URL: '',
    })),
    { keyStatus: 'missing', hostname: 'missing' },
  )
  assert.deepEqual(
    getPreviewSupabaseDiagnostics({ ...targetPreviewEnvironment(), CF_PAGES_BRANCH: '' }),
    null,
  )
})

test('reports malformed URLs and legacy/non-modern key formats as invalid', () => {
  assert.deepEqual(
    getPreviewSupabaseDiagnostics(targetPreviewEnvironment({
      VITE_SUPABASE_URL: 'https://kystcwxlqqzgjbdhdmap.supabase.co/rest/v1',
    })),
    { keyStatus: 'invalid', hostname: 'kystcwxlqqzgjbdhdmap.supabase.co' },
  )
  assert.deepEqual(
    getPreviewSupabaseDiagnostics(targetPreviewEnvironment({
      VITE_SUPABASE_PUBLISHABLE_KEY: 'eyJhbGciOiJIUzI1NiJ9.legacy-anon',
    })),
    { keyStatus: 'invalid', hostname: 'kystcwxlqqzgjbdhdmap.supabase.co' },
  )
  assert.deepEqual(
    getPreviewSupabaseDiagnostics(targetPreviewEnvironment({
      VITE_SUPABASE_URL: 'not-a-url',
    })),
    { keyStatus: 'invalid', hostname: 'missing' },
  )
})

test('diagnostics are disabled outside Cloudflare Pages or on main without reading Vite variables', () => {
  const environment = {
    CF_PAGES: '0',
    CF_PAGES_BRANCH: 'feature',
    get VITE_SUPABASE_URL() {
      assert.fail('non-Pages builds must not read the Vite URL')
    },
    get VITE_SUPABASE_PUBLISHABLE_KEY() {
      assert.fail('non-Pages builds must not read the Publishable key')
    },
  }
  assert.equal(getPreviewSupabaseDiagnostics(environment), null)

  const mainEnvironment = {
    CF_PAGES: '1',
    CF_PAGES_BRANCH: 'main',
    get VITE_SUPABASE_URL() {
      assert.fail('main builds must not read the Vite URL')
    },
    get VITE_SUPABASE_PUBLISHABLE_KEY() {
      assert.fail('main builds must not read the Publishable key')
    },
  }
  assert.equal(getPreviewSupabaseDiagnostics(mainEnvironment), null)
})
