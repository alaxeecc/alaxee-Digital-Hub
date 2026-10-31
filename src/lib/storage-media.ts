import { createSignedStorageUrlCache } from './storage-media-cache.mjs'
import { supabase } from './supabase'
import { useAuth } from '../stores/auth'

const signedUrlCache = createSignedStorageUrlCache(
  (bucket: string, path: string, expiresIn: number) =>
    supabase.storage.from(bucket).createSignedUrl(path, expiresIn),
)

export function getCachedStorageSignedUrl(
  bucket: 'avatars' | 'wallpapers',
  userId: string,
  path: string,
  expiresIn = 86_400,
): Promise<string> {
  const ownerId = String(userId || '').trim()
  const currentUserId = useAuth().user.value?.id
  const normalizedPath = String(path || '').replace(/^\\/+/, '')

  // Signed URLs are bearer credentials. Never let a cached URL outlive the
  // account that was authorized to request the private storage object.
  if (!ownerId || currentUserId !== ownerId) {
    return Promise.reject(new Error('当前登录账号无权读取这张私有图片。'))
  }
  if (!normalizedPath.startsWith(`${ownerId}/`)) {
    return Promise.reject(new Error('私有图片路径与当前账号不匹配。'))
  }

  return signedUrlCache.get(bucket, normalizedPath, expiresIn)
}

export function invalidateCachedStorageSignedUrl(
  bucket?: 'avatars' | 'wallpapers',
  path?: string,
): void {
  signedUrlCache.invalidate(bucket, path)
}
