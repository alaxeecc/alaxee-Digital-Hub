import { createSignedStorageUrlCache } from './storage-media-cache.mjs'
import { supabase } from './supabase'

const signedUrlCache = createSignedStorageUrlCache(
  (bucket: string, path: string, expiresIn: number) =>
    supabase.storage.from(bucket).createSignedUrl(path, expiresIn),
)

export function getCachedStorageSignedUrl(
  bucket: 'avatars' | 'wallpapers',
  path: string,
  expiresIn = 86_400,
): Promise<string> {
  return signedUrlCache.get(bucket, path, expiresIn)
}

export function invalidateCachedStorageSignedUrl(
  bucket?: 'avatars' | 'wallpapers',
  path?: string,
): void {
  signedUrlCache.invalidate(bucket, path)
}
