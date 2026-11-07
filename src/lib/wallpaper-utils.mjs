export const WALLPAPER_BUCKET = 'wallpapers'
export const WALLPAPER_STORAGE_PREFIX = 'storage:wallpapers/'
export const MAX_WALLPAPER_INPUT_SIZE = 100 * 1024 * 1024
export const MAX_WALLPAPER_PIXELS = 80_000_000
export const MAX_WALLPAPER_OUTPUT_SIZE = 2 * 1024 * 1024

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

export function getWallpaperFileError(file) {
  if (!file || typeof file !== 'object') return '请选择图片文件。'
  if (!ALLOWED_TYPES.has(String(file.type || '').toLowerCase())) return '壁纸仅支持 JPG、PNG 或 WebP 图片。'
  if (!Number.isFinite(Number(file.size)) || Number(file.size) <= 0) return '图片为空或无法读取。'
  if (Number(file.size) > MAX_WALLPAPER_INPUT_SIZE) return '原始图片不能超过 100 MB。'
  return null
}

export function createWallpaperStorageReference(path) {
  const normalized = String(path || '').replace(/^\/+/, '')
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i.test(normalized)) {
    throw new Error('壁纸存储路径无效。')
  }
  return `${WALLPAPER_STORAGE_PREFIX}${normalized}`
}

export function isWallpaperStorageReference(value) {
  return typeof value === 'string'
    && new RegExp(`^storage:wallpapers/${UUID_PATTERN}/${UUID_PATTERN}\\.webp$`, 'i').test(value)
}

export function getWallpaperStoragePath(value) {
  if (!isWallpaperStorageReference(value)) return null
  return value.slice(WALLPAPER_STORAGE_PREFIX.length)
}

export function isWallpaperPixelCountSafe(width, height) {
  const w = Number(width)
  const h = Number(height)
  return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 && w * h <= MAX_WALLPAPER_PIXELS
}

export function getWallpaperDimensions(width, height, maxWidth = 1920, maxHeight = 1200) {
  const w = Number(width)
  const h = Number(height)
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return { width: 0, height: 0 }
  const scale = Math.min(1, maxWidth / w, maxHeight / h)
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) }
}
