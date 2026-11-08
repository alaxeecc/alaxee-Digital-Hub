import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { verifyBuiltSupabaseTarget } from '../scripts/verify-built-supabase-target.mjs'

const projectRef = 'kystcwxlqqzgjbdhdmap'
const expectedOrigin = 'https://' + projectRef + '.supabase.co'
const sha = 'a'.repeat(40)

async function createDist({
  indexSha = sha,
  entrySource = 'const supabaseUrl = "' + expectedOrigin + '"; const publishableKey = "sb_publishable_test_123";',
} = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'alaxee-qa-dist-test-'))
  await mkdir(path.join(root, 'assets'), { recursive: true })
  await writeFile(
    path.join(root, 'index.html'),
    '<meta name="alaxee-build-sha" content="' + indexSha + '"><script type="module" src="/assets/index.js"></script>',
  )
  await writeFile(path.join(root, 'assets/index.js'), entrySource)
  return root
}

test('verifies a local built bundle against the full SHA and exact Singapore project', async () => {
  const root = await createDist()
  try {
    const result = await verifyBuiltSupabaseTarget({
      distDir: root,
      expectedSha: sha,
      expectedProjectRef: projectRef,
    })
    assert.equal(result.buildSha, sha)
    assert.equal(result.supabaseOrigin, expectedOrigin)
    assert.equal(result.javascriptAssetsInspected, 1)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('rejects a Sydney backend in the local build', async () => {
  const root = await createDist({
    entrySource: 'const supabaseUrl = "https://xcvxpallbauhpgigyxeh.supabase.co";',
  })
  try {
    await assert.rejects(
      verifyBuiltSupabaseTarget({ distDir: root, expectedSha: sha, expectedProjectRef: projectRef }),
      /does not contain the approved Supabase host/,
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('rejects a stale or missing full SHA marker', async () => {
  const root = await createDist({ indexSha: 'b'.repeat(40) })
  try {
    await assert.rejects(
      verifyBuiltSupabaseTarget({ distDir: root, expectedSha: sha, expectedProjectRef: projectRef }),
      /SHA marker mismatch/,
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('rejects external imports in the compiled module graph', async () => {
  const root = await createDist({
    entrySource: 'const supabaseUrl = "' + expectedOrigin + '"; import("https://evil.example/module.js");',
  })
  try {
    await assert.rejects(
      verifyBuiltSupabaseTarget({ distDir: root, expectedSha: sha, expectedProjectRef: projectRef }),
      /non-local module/,
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('recursively inspects nested modules in the built module graph', async () => {
  const root = await createDist({
    entrySource: 'const supabaseUrl = "' + expectedOrigin + '"; const key = "sb_publishable_test_123"; import("./nested.js");',
  })
  try {
    await writeFile(
      path.join(root, 'assets/nested.js'),
      'const nestedUrl = "' + expectedOrigin + '";',
    )
    const result = await verifyBuiltSupabaseTarget({
      distDir: root,
      expectedSha: sha,
      expectedProjectRef: projectRef,
    })
    assert.equal(result.javascriptAssetsInspected, 2)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('validates one modern Publishable key in the compiled module graph', async () => {
  const key = 'sb_publishable_test_123'
  const root = await createDist({
    entrySource: 'const supabaseUrl = "' + expectedOrigin + '"; const key = "' + key + '";',
  })
  try {
    const result = await verifyBuiltSupabaseTarget({
      distDir: root,
      expectedSha: sha,
      expectedProjectRef: projectRef,
    })
    assert.match(result.keyFingerprint, /^[0-9a-f]{64}$/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('rejects a compiled module graph with no modern Publishable key', async () => {
  const root = await createDist({
    entrySource: 'const supabaseUrl = "' + expectedOrigin + '"; const key = "legacy-anon-jwt";',
  })
  try {
    await assert.rejects(
      verifyBuiltSupabaseTarget({ distDir: root, expectedSha: sha, expectedProjectRef: projectRef }),
      /does not contain a modern Supabase Publishable key/,
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('rejects multiple distinct Publishable keys in a compiled module graph', async () => {
  const root = await createDist({
    entrySource: 'const supabaseUrl = "' + expectedOrigin + '"; const keyA = "sb_publishable_a"; const keyB = "sb_publishable_b";',
  })
  try {
    await assert.rejects(
      verifyBuiltSupabaseTarget({ distDir: root, expectedSha: sha, expectedProjectRef: projectRef }),
      /multiple distinct Publishable keys/,
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
