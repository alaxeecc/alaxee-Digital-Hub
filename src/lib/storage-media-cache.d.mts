export interface SignedStorageUrlCacheOptions {
  now?: () => number
  safetyWindowMs?: number
}

export interface SignedStorageUrlResult {
  data?: { signedUrl?: string | null } | null
  error?: { message?: string } | string | null
}

export interface SignedStorageUrlCache {
  get(bucket: string, path: string, expiresIn?: number): Promise<string>
  invalidate(bucket?: string, path?: string): void
}

/** Shares concurrent signed-URL requests and reuses URLs until shortly before expiry. */
export function createSignedStorageUrlCache<T extends SignedStorageUrlResult>(
  fetcher: (bucket: string, path: string, expiresIn: number) => T | PromiseLike<T>,
  options?: SignedStorageUrlCacheOptions,
): SignedStorageUrlCache
