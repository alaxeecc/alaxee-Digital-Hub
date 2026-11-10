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

export type TimePhase = 'dawn' | 'noon' | 'dusk' | 'night'

export const TIME_PHASES: Record<TimePhase, { label: string; startHour: number; endHour: number }> = {
  dawn: { label: '晨曦', startHour: 5, endHour: 9 },
  noon: { label: '正午', startHour: 11, endHour: 14 },
  dusk: { label: '暮光', startHour: 17, endHour: 19 },
  night: { label: '星夜', startHour: 21, endHour: 4 },
}

export function getTimePhase(date = new Date()): TimePhase {
  const hour = date.getHours()
  if (hour >= TIME_PHASES.dawn.startHour && hour < TIME_PHASES.dawn.endHour) return 'dawn'
  if (hour >= TIME_PHASES.noon.startHour && hour < TIME_PHASES.noon.endHour) return 'noon'
  if (hour >= TIME_PHASES.dusk.startHour && hour < TIME_PHASES.dusk.endHour) return 'dusk'
  return 'night'
}

export function setTimePhase(phase: TimePhase): void {
  const root = document.documentElement
  root.dataset.timePhase = phase
  root.style.setProperty('--time-phase', phase)

  // Dynamic time phase variables (CSS will handle transitions)
  if (phase === 'dawn') {
    root.style.setProperty('--time-phase-gradient', 'linear-gradient(135deg, #FFA500, #FFD700)')
    root.style.setProperty('--time-phase-particle-colors', '#FFD700, #FFA500, #FF6347, #FFB6C1, #FFE4B5')
  } else if (phase === 'noon') {
    root.style.setProperty('--time-phase-gradient', 'linear-gradient(135deg, #87CEEB, #00BFFF)')
    root.style.setProperty('--time-phase-particle-colors', '#FFFFFF, #FFFFE0, #00FFFF, #ADFF2F, #7FFFD4')
  } else if (phase === 'dusk') {
    root.style.setProperty('--time-phase-gradient', 'linear-gradient(135deg, #1E90FF, #4B0082)')
    root.style.setProperty('--time-phase-particle-colors', '#4169E1, #8A2BE2, #9370DB, #4B0082, #00008B')
  } else {
    root.style.setProperty('--time-phase-gradient', 'linear-gradient(135deg, #000000, #191970)')
    root.style.setProperty('--time-phase-particle-colors', '#FFFFE0, #FFFFFF, #E0FFFF, #D3D3D3, #F0F8FF')
  }

  // 5 runtime theme variables for the Logo/experience blueprints.
  // Color values reuse the --time-phase-* baseline above; semantic runtime
  // variables (ambient / motion-rhythm) are layered on top of the baseline.
  // Honor the Liquid Motion safety valve: all motion is governed by the
  // prefers-reduced-motion valve, so reduce-motion only needs to scale motion
  // rhythm; colors are static and applied unconditionally.
  let ambient = 1
  let motionRhythm = 1
  let ambientGlow = 0.3
  let liquidOpacity = 0.82
  let elasticBounce = 0.92

  if (phase === 'dawn') {
    ambient = 1.05
    ambientGlow = 0.34
    liquidOpacity = 0.86
    elasticBounce = 0.9
  } else if (phase === 'noon') {
    ambient = 1.15
    ambientGlow = 0.28
    liquidOpacity = 0.78
    elasticBounce = 0.88
  } else if (phase === 'dusk') {
    ambient = 0.95
    ambientGlow = 0.36
    liquidOpacity = 0.84
    elasticBounce = 0.94
  } else {
    ambient = 0.85
    ambientGlow = 0.32
    liquidOpacity = 0.9
    elasticBounce = 0.96
  }

  // Motion rhythm is gated by the reduce-motion valve so a user who opts out
  // of motion keeps the variables but gets no visible motion.
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    motionRhythm = 0
  }

  root.style.setProperty('--ambient', `${ambient}`)
  root.style.setProperty('--motion-rhythm', `${motionRhythm}`)
  root.style.setProperty('--ambient-glow', `${ambientGlow}`)
  root.style.setProperty('--liquid-opacity', `${liquidOpacity}`)
  root.style.setProperty('--elastic-bounce', `${elasticBounce}`)
}

// Morph crossfade progress (0–1) shared with the phased logo component.
// Written by AlaxeeLogo at each time-phase transition; consumed as the
// `--morph-progress` custom property so CSS can drive the crossfade.
export function setMorphProgress(value: number): void {
  if (typeof document === 'undefined') return
  const clamped = Math.min(1, Math.max(0, value))
  document.documentElement.style.setProperty('--morph-progress', `${clamped}`)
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

  // Apply time phase
  const currentPhase = getTimePhase()
  setTimePhase(currentPhase)
}
