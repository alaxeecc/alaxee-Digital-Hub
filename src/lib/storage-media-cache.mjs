export function createSignedStorageUrlCache(fetcher, options = {}) {
  if (typeof fetcher !== 'function') throw new TypeError('fetcher must be a function')

  const now = typeof options.now === 'function' ? options.now : Date.now
  const safetyWindowMs = Number.isFinite(options.safetyWindowMs)
    ? Math.max(0, options.safetyWindowMs)
    : 60_000
  const cache = new Map()
  const pending = new Map()

  function makeKey(bucket, path, expiresIn) {
    return `${String(bucket).trim()}/${String(path).trim()}::${Number(expiresIn)}`
  }

  function get(bucket, path, expiresIn = 86_400) {
    const normalizedBucket = String(bucket || '').trim()
    const normalizedPath = String(path || '').trim()
    const lifetime = Number(expiresIn)

    if (!normalizedBucket || !normalizedPath) {
      return Promise.reject(new TypeError('bucket and path are required'))
    }
    if (!Number.isFinite(lifetime) || lifetime <= 0) {
      return Promise.reject(new TypeError('expiresIn must be a positive number of seconds'))
    }

    const key = makeKey(normalizedBucket, normalizedPath, lifetime)
    const currentTime = now()
    const cached = cache.get(key)
    if (cached && cached.expiresAt > currentTime) return Promise.resolve(cached.url)

    const existing = pending.get(key)
    if (existing) return existing

    const request = Promise.resolve()
      .then(() => fetcher(normalizedBucket, normalizedPath, lifetime))
      .then((result) => {
        if (result?.error) {
          const message = result.error.message || String(result.error)
          throw new Error(message)
        }
        const url = result?.data?.signedUrl
        if (typeof url !== 'string' || !url) {
          throw new Error('Storage did not return a signed URL')
        }
        const cacheLifetime = Math.max(1_000, lifetime * 1_000 - safetyWindowMs)
        cache.set(key, { url, expiresAt: now() + cacheLifetime })
        return url
      })
      .finally(() => {
        pending.delete(key)
      })

    pending.set(key, request)
    return request
  }

  function invalidate(bucket, path) {
    if (bucket === undefined || path === undefined) {
      cache.clear()
      return
    }
    for (const key of cache.keys()) {
      if (key.startsWith(`${String(bucket).trim()}/${String(path).trim()}::`)) {
        cache.delete(key)
      }
    }
  }

  return Object.freeze({ get, invalidate })
}
