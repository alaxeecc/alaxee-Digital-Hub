import type { VisualPreferences } from './visual-preferences.mjs'

/**
 * 主题偏好。
 *
 * 取值来自 alaxee-kit 的四套视觉预设（写在 <html data-ax-theme> 上）：
 *   xi     曦·晨粉   —— 浅色，默认。品牌玫瑰／蜜桃／晨金
 *   dusk   暮·梅子   —— 深色，夜里 19–5 点自动启用
 *   glass  夜·磨砂   —— 深色玻璃，高模糊
 *   alaxee 夜空蓝紫   —— 保留给喜欢原版夜间氛围的用户
 *
 * 另外两个值是**兼容旧数据**的别名，不再表示「深色/浅色」二元：
 *   system  跟随系统明暗 → 白天 xi / 夜里 dusk
 *   light   等同 xi        dark 等同 dusk
 */
export type ThemePreference = 'xi' | 'dusk' | 'glass' | 'alaxee' | 'system' | 'light' | 'dark'

const AX_THEMES = ['xi', 'dusk', 'glass', 'alaxee'] as const
export type AxTheme = (typeof AX_THEMES)[number]

let currentPreference: ThemePreference = 'xi'
let mediaQuery: MediaQueryList | null = null

function isAxTheme(value: unknown): value is AxTheme {
  return typeof value === 'string' && (AX_THEMES as readonly string[]).includes(value)
}

/** 归一化：把旧别名映射到四套预设之一。 */
export function resolveTheme(theme: ThemePreference, prefersLight = true): AxTheme {
  if (isAxTheme(theme)) return theme
  if (theme === 'light') return 'xi'
  if (theme === 'dark') return 'dusk'
  // system / 'auto' / 任何未知值
  return prefersLight ? 'xi' : 'dusk'
}

function updateResolvedTheme(): void {
  const prefersLight = mediaQuery?.matches ?? true
  const resolved = resolveTheme(currentPreference, prefersLight)
  const root = document.documentElement
  // kit 的变量选择器只认 data-ax-theme
  root.dataset.axTheme = resolved
  // 旧样式表里还有个别 :root[data-theme='light'] 特例，同步一份保持可读性
  root.dataset.theme = resolved === 'xi' ? 'light' : 'dark'
  root.style.colorScheme = resolved === 'xi' ? 'light' : 'dark'
}

export function applyTheme(theme: ThemePreference): void {
  currentPreference = theme
  if (mediaQuery) {
    mediaQuery.removeEventListener('change', updateResolvedTheme)
    mediaQuery = null
  }
  const usesSystem = theme === 'system'
  if (usesSystem && typeof window.matchMedia === 'function') {
    mediaQuery = window.matchMedia('(prefers-color-scheme: light)')
    mediaQuery.addEventListener('change', updateResolvedTheme)
  }
  updateResolvedTheme()
}

/**
 * 把界面预设压缩成数据库 `user_settings.theme` 能接受的值。
 *
 * 该列有 `check (theme in ('dark','light','system'))` 约束（见 0001 迁移），
 * 是线上库的既有结构，阶段 2 不改库，因此精确预设另存于 layout JSON，
 * 列里只存兼容值：xi→light、dusk/alaxee→dark、glass→system。
 */
export function toDatabaseTheme(theme: ThemePreference): 'dark' | 'light' | 'system' {
  if (theme === 'system' || theme === 'glass') return 'system'
  if (theme === 'xi' || theme === 'light') return 'light'
  return 'dark'
}

/** 从数据库读回的兼容值 + layout 里保存的精确预设，还原成界面预设。 */
export function fromStoredTheme(columnTheme: unknown, storedAxTheme: unknown): ThemePreference {
  if (isAxTheme(storedAxTheme)) return storedAxTheme
  if (columnTheme === 'light') return 'xi'
  if (columnTheme === 'dark') return 'dusk'
  if (columnTheme === 'system') return 'system'
  return 'xi'
}

/**
 * 自定义强调色。
 *
 * 阶段 2 之前这里直接覆写 --accent / --accent-strong，而 kit 的组件读的是
 * --ax-accent，于是「换强调色」在 kit 组件上完全无效。现在两个都写。
 * 传空值表示「回到当前预设的品牌色」。
 */
export function applyAccent(accent: string): void {
  const root = document.documentElement
  const safe = /^#[0-9a-fA-F]{6}$/.test(accent) ? accent : ''
  if (!safe) {
    root.style.removeProperty('--accent')
    root.style.removeProperty('--accent-strong')
    root.style.removeProperty('--ax-accent')
    root.style.removeProperty('--ax-accent-hover')
    return
  }
  root.style.setProperty('--accent', safe)
  root.style.setProperty('--accent-strong', safe)
  root.style.setProperty('--ax-accent', safe)
  root.style.setProperty('--ax-accent-hover', safe)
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
