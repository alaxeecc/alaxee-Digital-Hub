export const VISUAL_PRESET_IDS = Object.freeze(['aurora', 'solstice', 'prism', 'nocturne', 'observatory', 'atelier'])
export const MOTION_LEVELS = Object.freeze(['full', 'subtle', 'off'])
export const VISUAL_STORAGE_KEY_GUEST = 'alaxee-visual:guest'

export const VISUAL_PRESETS = Object.freeze([
  { id: 'aurora', name: '极光漫游', nameEn: 'AURORA', description: '蓝紫极光、流动光带与星尘微光', colors: ['#7c8cff', '#52d6d0', '#bd86ef'] },
  { id: 'solstice', name: '曦光', nameEn: 'SOLSTICE', description: '日出金色、暖橙光晕与柔和呼吸感', colors: ['#f3ad70', '#e98cac', '#e8d18b'] },
  { id: 'prism', name: '棱镜花园', nameEn: 'PRISM', description: '粉紫与青蓝折射，轻盈的玻璃质感', colors: ['#bd8df0', '#79cce4', '#f0a9cd'] },
  { id: 'nocturne', name: '深海夜航', nameEn: 'NOCTURNE', description: '深海蓝绿、缓慢波纹与克制的光点', colors: ['#45bdb4', '#488cbd', '#7b9cf0'] },
  { id: 'observatory', name: '流动观测站', nameEn: 'LIVING OBSERVATORY', description: '测绘等高线、轨道扫描与黄铜定位信标', colors: ['#10283d', '#286071', '#d8b77b'] },
  { id: 'atelier', name: '纸感工坊', nameEn: 'ATELIER / FIELD NOTES', description: '编辑部排版、纸张肌理与朱红印记', colors: ['#f0e8d8', '#292a25', '#c65b43'] },
])

export function createDefaultVisualPreferences() {
  return { version: 1, preset: 'aurora', motion: 'full', wallpaperRef: null, wallpaperOverlay: 0.42, wallpaperBlur: 0 }
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback
}

function validWallpaperReference(value) {
  return typeof value === 'string'
    && /^storage:wallpapers\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i.test(value)
}

export function normalizeVisualPreferences(input) {
  const source = isRecord(input) ? input : {}
  return {
    version: 1,
    preset: VISUAL_PRESET_IDS.includes(source.preset) ? source.preset : 'aurora',
    motion: MOTION_LEVELS.includes(source.motion) ? source.motion : 'full',
    wallpaperRef: validWallpaperReference(source.wallpaperRef) ? source.wallpaperRef : null,
    wallpaperOverlay: clampNumber(source.wallpaperOverlay, 0.12, 0.82, 0.42),
    wallpaperBlur: clampNumber(source.wallpaperBlur, 0, 12, 0),
  }
}

export function readVisualPreferences(layoutValue) {
  if (!isRecord(layoutValue)) return createDefaultVisualPreferences()
  return normalizeVisualPreferences(layoutValue.visual)
}

export function writeVisualPreferences(layoutValue, preferences) {
  const base = isRecord(layoutValue) ? { ...layoutValue } : {}
  base.visual = normalizeVisualPreferences(preferences)
  return base
}

export function getVisualPreset(presetId) {
  return VISUAL_PRESETS.find((preset) => preset.id === presetId) || VISUAL_PRESETS[0]
}
