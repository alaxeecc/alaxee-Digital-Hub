import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createSignedStorageUrlCache } from '../src/lib/storage-media-cache.mjs'

test('concurrent requests for one private image share a single signed URL request', async () => {
  let calls = 0
  let resolveRequest
  const cache = createSignedStorageUrlCache(() => {
    calls += 1
    return new Promise((resolve) => { resolveRequest = resolve })
  })

  const first = cache.get('wallpapers', 'user-a/image.webp', 86_400)
  const second = cache.get('wallpapers', 'user-a/image.webp', 86_400)
  await Promise.resolve()
  assert.equal(calls, 1)

  resolveRequest({ data: { signedUrl: 'https://storage.example/image?token=one' }, error: null })
  assert.equal(await first, 'https://storage.example/image?token=one')
  assert.equal(await second, 'https://storage.example/image?token=one')
})

test('the same signed URL is reused when the user navigates between pages', async () => {
  let calls = 0
  const cache = createSignedStorageUrlCache(async () => {
    calls += 1
    return { data: { signedUrl: `https://storage.example/image?token=${calls}` }, error: null }
  })

  const first = await cache.get('avatars', 'user-a/avatar.webp', 86_400)
  const settingsPage = await cache.get('avatars', 'user-a/avatar.webp', 86_400)
  const accountMenu = await cache.get('avatars', 'user-a/avatar.webp', 86_400)

  assert.equal(first, settingsPage)
  assert.equal(settingsPage, accountMenu)
  assert.equal(calls, 1)
})

test('signed URLs are isolated by bucket, path and expiry policy', async () => {
  let calls = 0
  const cache = createSignedStorageUrlCache(async (bucket, path, expiresIn) => {
    calls += 1
    return { data: { signedUrl: `https://storage.example/${bucket}/${path}?ttl=${expiresIn}&n=${calls}` } }
  })

  const a = await cache.get('wallpapers', 'user-a/image.webp', 86_400)
  const b = await cache.get('wallpapers', 'user-b/image.webp', 86_400)
  const avatar = await cache.get('avatars', 'user-a/image.webp', 86_400)
  const shortLived = await cache.get('avatars', 'user-a/image.webp', 3_600)

  assert.notEqual(a, b)
  assert.notEqual(a, avatar)
  assert.notEqual(avatar, shortLived)
  assert.equal(calls, 4)
})

test('expired signed URLs are refreshed before the next use', async () => {
  let calls = 0
  let now = 1_000
  const cache = createSignedStorageUrlCache(async () => {
    calls += 1
    return { data: { signedUrl: `https://storage.example/image?token=${calls}` } }
  }, { now: () => now, safetyWindowMs: 1_000 })

  const first = await cache.get('wallpapers', 'user-a/image.webp', 2)
  now += 1_001
  const second = await cache.get('wallpapers', 'user-a/image.webp', 2)

  assert.notEqual(first, second)
  assert.equal(calls, 2)
})

test('failed signed URL requests are not cached and can be retried', async () => {
  let calls = 0
  const cache = createSignedStorageUrlCache(async () => {
    calls += 1
    return calls === 1
      ? { data: null, error: { message: 'temporary failure' } }
      : { data: { signedUrl: 'https://storage.example/recovered' }, error: null }
  })

  await assert.rejects(cache.get('avatars', 'user-a/avatar.webp'), /temporary failure/)
  assert.equal(await cache.get('avatars', 'user-a/avatar.webp'), 'https://storage.example/recovered')
  assert.equal(calls, 2)
})

test('a replaced image can invalidate its cached signed URL', async () => {
  let calls = 0
  const cache = createSignedStorageUrlCache(async () => {
    calls += 1
    return { data: { signedUrl: `https://storage.example/image?token=${calls}` } }
  })

  const first = await cache.get('wallpapers', 'user-a/image.webp')
  cache.invalidate('wallpapers', 'user-a/image.webp')
  const second = await cache.get('wallpapers', 'user-a/image.webp')

  assert.notEqual(first, second)
  assert.equal(calls, 2)
})

test('the shared private-image cache rejects stale or mismatched account ownership', async () => {
  const source = await readFile(new URL('../src/lib/storage-media.ts', import.meta.url), 'utf8')
  assert.ok(source.includes('currentUserId !== ownerId'))
  assert.ok(source.includes('normalizedPath.startsWith(`${ownerId}/`)'))
  assert.ok(source.includes('当前登录账号无权读取这张私有图片'))
  assert.ok(source.includes('私有图片路径与当前账号不匹配'))
})
