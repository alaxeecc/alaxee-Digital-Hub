import test from 'node:test'
import assert from 'node:assert/strict'
import { createUserSettingsLoader } from '../src/lib/user-settings-cache.mjs'

test('concurrent requests for the same account share one request', async () => {
  let calls = 0
  let resolveRequest
  const loader = createUserSettingsLoader(() => {
    calls += 1
    return new Promise((resolve) => { resolveRequest = resolve })
  })

  const first = loader.load('user-a')
  const second = loader.load('user-a')
  assert.equal(calls, 0)
  await Promise.resolve()
  assert.equal(calls, 1)
  resolveRequest({ data: { theme: 'dark' }, error: null })
  assert.deepEqual(await first, { data: { theme: 'dark' }, error: null })
  assert.deepEqual(await second, { data: { theme: 'dark' }, error: null })
})

test('short-lived cache avoids duplicate settings reads during initial page mount', async () => {
  let calls = 0
  let now = 100
  const loader = createUserSettingsLoader(async (userId) => {
    calls += 1
    return { data: { userId }, error: null }
  }, { ttlMs: 2000, now: () => now })

  const first = await loader.load('user-a')
  const second = await loader.load('user-a')
  assert.equal(calls, 1)
  assert.deepEqual(second, first)

  now = 2101
  await loader.load('user-a')
  assert.equal(calls, 2)
})

test('settings cache is isolated by account and can be invalidated after writes', async () => {
  let calls = 0
  const loader = createUserSettingsLoader(async (userId) => {
    calls += 1
    return { data: { userId, version: calls }, error: null }
  })

  const a1 = await loader.load('user-a')
  const b1 = await loader.load('user-b')
  assert.notDeepEqual(a1, b1)
  loader.invalidate('user-a')
  const a2 = await loader.load('user-a')
  assert.notDeepEqual(a1, a2)
  assert.equal(calls, 3)
})

test('failed reads are not cached and can be retried', async () => {
  let calls = 0
  const loader = createUserSettingsLoader(async () => {
    calls += 1
    return calls === 1
      ? { data: null, error: new Error('temporary') }
      : { data: { theme: 'light' }, error: null }
  })

  await loader.load('user-a')
  const recovered = await loader.load('user-a')
  assert.equal(calls, 2)
  assert.equal(recovered.data.theme, 'light')
})
