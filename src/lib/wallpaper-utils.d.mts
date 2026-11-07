export const WALLPAPER_BUCKET: string
export const WALLPAPER_STORAGE_PREFIX: string
export const MAX_WALLPAPER_INPUT_SIZE: number
export const MAX_WALLPAPER_PIXELS: number
export const MAX_WALLPAPER_OUTPUT_SIZE: number
export function getWallpaperFileError(file: Pick<File, 'type' | 'size'> | null | undefined): string | null
export function createWallpaperStorageReference(path: string): string
export function isWallpaperStorageReference(value: string | null | undefined): boolean
export function getWallpaperStoragePath(value: string | null | undefined): string | null
export function isWallpaperPixelCountSafe(width: number, height: number): boolean
export function getWallpaperDimensions(width: number, height: number, maxWidth?: number, maxHeight?: number): { width: number; height: number }
