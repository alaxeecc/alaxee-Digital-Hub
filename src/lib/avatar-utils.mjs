export const MAX_AVATAR_FILE_SIZE = 8 * 1024 * 1024
export const MAX_AVATAR_DATA_URL_LENGTH = 480 * 1024

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
const DATA_IMAGE_PATTERN = /^data:image\/(?:webp|png|jpeg);base64,[a-z0-9+/]+={0,2}$/i
export const AVATAR_STORAGE_PREFIX = 'storage:avatars/'

export function getAvatarFileError(file) {
  if (!file || typeof file !== 'object') return '请选择图片文件。'
  if (!ALLOWED_IMAGE_TYPES.has(String(file.type || '').toLowerCase())) {
    return '仅支持 PNG、JPG、WebP 或 GIF 图片。'
  }
  if (!Number.isFinite(Number(file.size)) || Number(file.size) <= 0) return '图片文件为空或无法读取。'
  if (Number(file.size) > MAX_AVATAR_FILE_SIZE) return '原始图片不能超过 8 MB，请先压缩图片后再试。'
  return null
}

export function isAllowedAvatarValue(value) {
  if (value == null || String(value).trim() === '') return true
  const normalized = String(value).trim()
  if (normalized.length > MAX_AVATAR_DATA_URL_LENGTH) return false
  if (DATA_IMAGE_PATTERN.test(normalized)) return true
  try {
    return new URL(normalized).protocol === 'https:'
  } catch {
    return false
  }
}


export function avatarDataUrlToBlob(value) {
  const match = String(value || '').match(/^data:(image\/(?:webp|png|jpeg));base64,([a-z0-9+/]+={0,2})$/i)
  if (!match) throw new Error('头像数据格式不正确，请重新选择图片。')
  const mimeType = match[1].toLowerCase()
  const binary = atob(match[2])
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return new Blob([bytes], { type: mimeType })
}

export function isAvatarStorageReference(value) {
  return typeof value === 'string' && value.startsWith(AVATAR_STORAGE_PREFIX)
}

export function createAvatarStorageReference(path) {
  const normalized = String(path || '').replace(/^\/+/, '')
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:webp|png|jpg)$/i.test(normalized)) {
    throw new Error('头像存储路径无效。')
  }
  return `${AVATAR_STORAGE_PREFIX}${normalized}`
}

export function getAvatarStoragePath(value) {
  if (!value) return null
  const normalized = String(value).trim()
  if (isAvatarStorageReference(normalized)) {
    const path = normalized.slice(AVATAR_STORAGE_PREFIX.length)
    return path || null
  }
  try {
    const url = new URL(normalized)
    const marker = '/storage/v1/object/public/avatars/'
    const markerIndex = url.pathname.indexOf(marker)
    if (markerIndex < 0) return null
    const path = url.pathname.slice(markerIndex + marker.length)
    return path ? path.split('/').map((part) => decodeURIComponent(part)).join('/') : null
  } catch {
    return null
  }
}
