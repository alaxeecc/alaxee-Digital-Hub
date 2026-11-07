import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createWallpaperStorageReference,
  getWallpaperDimensions,
  getWallpaperFileError,
  isWallpaperPixelCountSafe,
  getWallpaperStoragePath,
  isWallpaperStorageReference,
  MAX_WALLPAPER_INPUT_SIZE,
  MAX_WALLPAPER_OUTPUT_SIZE,
  MAX_WALLPAPER_PIXELS,
  WALLPAPER_BUCKET,
} from '../src/lib/wallpaper-utils.mjs'

const userId = '123e4567-e89b-42d3-a456-426614174000'
const fileId = '123e4567-e89b-42d3-a456-426614174001'

test('uses a separate wallpaper bucket with bounded upload sizes', () => {
  assert.equal(WALLPAPER_BUCKET, 'wallpapers')
  assert.equal(MAX_WALLPAPER_INPUT_SIZE, 100 * 1024 * 1024)
  assert.equal(MAX_WALLPAPER_OUTPUT_SIZE, 2 * 1024 * 1024)
})

test('accepts only JPEG, PNG and WebP input images', () => {
  assert.equal(getWallpaperFileError({ type: 'image/jpeg', size: 100 }), null)
  assert.equal(getWallpaperFileError({ type: 'image/png', size: 100 }), null)
  assert.equal(getWallpaperFileError({ type: 'image/webp', size: 100 }), null)
  assert.match(getWallpaperFileError({ type: 'image/svg+xml', size: 100 }), /仅支持/)
})

test('accepts source images above the former 12 MB limit and rejects files above 100 MB', () => {
  assert.equal(getWallpaperFileError({ type: 'image/jpeg', size: 20 * 1024 * 1024 }), null)
  assert.match(getWallpaperFileError({ type: 'image/jpeg', size: MAX_WALLPAPER_INPUT_SIZE + 1 }), /100 MB/)
})

test('rejects empty source files', () => {
  assert.match(getWallpaperFileError({ type: 'image/jpeg', size: 0 }), /为空/)
  assert.match(getWallpaperFileError(null), /请选择/)
})

test('creates and parses account-scoped private wallpaper references', () => {
  const path = `${userId}/${fileId}.webp`
  const ref = createWallpaperStorageReference(path)
  assert.equal(ref, `storage:wallpapers/${path}`)
  assert.equal(isWallpaperStorageReference(ref), true)
  assert.equal(getWallpaperStoragePath(ref), path)
})

test('rejects paths outside the account UUID and WebP format', () => {
  assert.throws(() => createWallpaperStorageReference('../public.png'), /存储路径无效/)
  assert.equal(isWallpaperStorageReference('storage:wallpapers/../../public.webp'), false)
  assert.equal(getWallpaperStoragePath('storage:wallpapers/invalid'), null)
})

test('bounds decoded wallpaper dimensions to a safe pixel budget', () => {
  assert.equal(MAX_WALLPAPER_PIXELS, 80_000_000)
  assert.equal(isWallpaperPixelCountSafe(8000, 10000), true)
  assert.equal(isWallpaperPixelCountSafe(10000, 10000), false)
  assert.equal(isWallpaperPixelCountSafe(0, 100), false)
})

test('scales landscape and portrait images without distortion or upscaling', () => {
  assert.deepEqual(getWallpaperDimensions(3840, 2160), { width: 1920, height: 1080 })
  assert.deepEqual(getWallpaperDimensions(1080, 1920), { width: 675, height: 1200 })
  assert.deepEqual(getWallpaperDimensions(1280, 720), { width: 1280, height: 720 })
  assert.deepEqual(getWallpaperDimensions(0, 100), { width: 0, height: 0 })
})
