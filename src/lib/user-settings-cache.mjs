export function createUserSettingsLoader(fetcher, options = {}) {
  if (typeof fetcher !== 'function') throw new TypeError('fetcher must be a function')

  const ttlMs = Number.isFinite(options.ttlMs) ? Math.max(0, options.ttlMs) : 2000
  const now = typeof options.now === 'function' ? options.now : Date.now
  const pending = new Map()
  const cache = new Map()

  function load(userId) {
    const key = String(userId || '').trim()
    if (!key) return Promise.reject(new TypeError('userId is required'))

    const cached = cache.get(key)
    if (cached && cached.expiresAt > now()) return Promise.resolve(cached.value)

    const existing = pending.get(key)
    if (existing) return existing

    const request = Promise.resolve()
      .then(() => fetcher(key))
      .then((value) => {
        // Do not cache errors; a transient network issue must be retryable.
        if (!value?.error && ttlMs > 0) {
          cache.set(key, { value, expiresAt: now() + ttlMs })
        }
        return value
      })
      .finally(() => {
        pending.delete(key)
      })

    pending.set(key, request)
    return request
  }

  function invalidate(userId) {
    if (userId === undefined || userId === null) {
      cache.clear()
      return
    }
    cache.delete(String(userId))
  }

  return Object.freeze({ load, invalidate })
}
