export const MAX_AVATAR_FILE_SIZE = 8 * 1024 * 1024
export const MAX_AVATAR_DATA_URL_LENGTH = 480 * 1024

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
const DATA_IMAGE_PATTERN = /^data:image\/(?:webp|png|jpeg);base64,[a-z0-9+/]+={0,2}$/i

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
