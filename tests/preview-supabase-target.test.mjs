import assert from 'node:assert/strict'
import test from 'node:test'

import {
  assertExpectedSupabaseOrigin,
  extractJavaScriptAssets,
  extractRelativeJavaScriptImports,
  extractSupabaseOrigins,
} from '../scripts/verify-preview-supabase-target.mjs'

test('extracts module scripts and Vite modulepreload assets', () => {
  const html = [
    '<link rel="modulepreload" crossorigin href="/assets/vendor-abc.js">',
    '<script type="module" src="/assets/index-def.js"></script>',
    '<script src="/ignored/legacy.js"></script>',
    '<link rel="stylesheet" href="/assets/style.css">',
  ].join('')

  assert.deepEqual(
    extractJavaScriptAssets(html).sort(),
    ['/assets/index-def.js', '/assets/vendor-abc.js'],
  )
})

test('finds static, side-effect and dynamic relative JavaScript imports', () => {
  const source = [
    'import { createClient } from "./supabase-client.js";',
    'import "./polyfill.js";',
    'const loadWidget = () => import("../widgets/widget-host.js");',
    'import("https://example.com/remote.js");',
    'import something from "vue";',
  ].join('\n')

  assert.deepEqual(
    extractRelativeJavaScriptImports(source).sort(),
    ['../widgets/widget-host.js', './polyfill.js', './supabase-client.js'],
  )
})

test('finds project Supabase origins without treating the fallback as a project', () => {
  assert.deepEqual(
    extractSupabaseOrigins(
      'const host="https://kystcwxlqqzgjbdhdmap.supabase.co";'
      + 'const fallback="https://placeholder.supabase.co";',
    ).sort(),
    ['https://kystcwxlqqzgjbdhdmap.supabase.co', 'https://placeholder.supabase.co'],
  )
})

test('accepts only the exact approved project host and the app placeholder', () => {
  assert.equal(
    assertExpectedSupabaseOrigin(
      ['https://kystcwxlqqzgjbdhdmap.supabase.co', 'https://placeholder.supabase.co'],
      'kystcwxlqqzgjbdhdmap',
    ),
    'https://kystcwxlqqzgjbdhdmap.supabase.co',
  )
})

test('fails closed when Preview bundle contains the Sydney production host', () => {
  assert.throws(
    () => assertExpectedSupabaseOrigin(
      [
        'https://kystcwxlqqzgjbdhdmap.supabase.co',
        'https://xcvxpallbauhpgigyxeh.supabase.co',
      ],
      'kystcwxlqqzgjbdhdmap',
    ),
    /unapproved Supabase host/,
  )
})

test('fails closed and reports only observed hostnames when the approved QA host is absent', () => {
  assert.throws(
    () => assertExpectedSupabaseOrigin(
      ['https://placeholder.supabase.co'],
      'kystcwxlqqzgjbdhdmap',
    ),
    /does not contain the approved Supabase host.*Observed Supabase host\(s\): https:\/\/placeholder\.supabase\.co/,
  )
})
