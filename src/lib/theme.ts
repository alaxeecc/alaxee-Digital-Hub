import type { VisualPreferences } from './visual-preferences.mjs'

export type ThemePreference = 'dark' | 'light' | 'system'

let currentPreference: ThemePreference = 'dark'
let mediaQuery: MediaQueryList | null = null

function updateResolvedTheme(): void {
  const prefersLight = mediaQuery?.matches ?? false
  const resolved = currentPreference === 'system'
    ? (prefersLight ? 'light' : 'dark')
    : currentPreference
  document.documentElement.dataset.theme = resolved
}

export function applyTheme(theme: ThemePreference): void {
  currentPreference = theme
  if (mediaQuery) {
    mediaQuery.removeEventListener('change', updateResolvedTheme)
    mediaQuery = null
  }
  if (theme === 'system' && typeof window.matchMedia === 'function') {
    mediaQuery = window.matchMedia('(prefers-color-scheme: light)')
    mediaQuery.addEventListener('change', updateResolvedTheme)
  }
  updateResolvedTheme()
}

export function applyAccent(accent: string): void {
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(accent) ? accent : '#7c9cff'
  document.documentElement.style.setProperty('--accent', safeAccent)
  document.documentElement.style.setProperty('--accent-strong', safeAccent)
}

function safeWallpaperUrl(value: string | null | undefined): string | null {
  if (!value || typeof value !== 'string') return null
  try {
    const parsed = new URL(value)
    if (parsed.protocol === 'https:' || parsed.protocol === 'blob:') return parsed.href
  } catch {
    return null
  }
  return null
}

const preloadedImages = new Map<string, { image: HTMLImageElement; promise: Promise<boolean> }>()

export function preloadWallpaperImage(url: string): Promise<boolean> {
  const safeUrl = safeWallpaperUrl(url)
  if (!safeUrl) return Promise.resolve(false)

  const cached = preloadedImages.get(safeUrl)
  if (cached) return cached.promise

  const image = new Image()
  image.decoding = 'async'
  const promise = new Promise<boolean>((resolve) => {
    image.onload = () => resolve(true)
    image.onerror = () => resolve(false)
    image.src = safeUrl
    if (image.complete) resolve(image.naturalWidth > 0)
  })

  // Keep the decoded image alive for this SPA session so revisiting Settings
  // does not have to fetch or decode the same private wallpaper again.
  preloadedImages.set(safeUrl, { image, promise })
  void promise.then((loaded) => {
    if (!loaded) preloadedImages.delete(safeUrl)
  })
  return promise
}

export function applyVisualPreferences(preferences: VisualPreferences, wallpaperUrl?: string | null, preserveCurrentWallpaper = false): void {
  const root = document.documentElement
  root.dataset.visualPreset = preferences.preset
  root.dataset.motion = preferences.motion
  const existingWallpaper = root.style.getPropertyValue('--wallpaper-image').trim() || 'none'
  const safeUrl = safeWallpaperUrl(wallpaperUrl)
  const wallpaperImage = preserveCurrentWallpaper
    ? existingWallpaper
    : safeUrl ? `url("${safeUrl.replace(/["\\\\\n\r]/g, '')}")` : 'none'
  root.dataset.wallpaper = wallpaperImage !== 'none' ? 'true' : 'false'
  root.style.setProperty('--wallpaper-image', wallpaperImage)
  root.style.setProperty('--wallpaper-overlay', String(Math.min(0.82, Math.max(0.12, preferences.wallpaperOverlay))))
  root.style.setProperty('--wallpaper-blur', `${Math.min(12, Math.max(0, preferences.wallpaperBlur))}px`)
}
