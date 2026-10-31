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
