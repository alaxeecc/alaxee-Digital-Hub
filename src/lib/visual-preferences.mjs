export const VISUAL_PRESET_IDS = Object.freeze([
  'nebula', 'abyss', 'ember', 'moonlit',
  // Historical values are recognized and mapped to the four current directions.
  'alaxee', 'aurora', 'solstice', 'prism', 'nocturne', 'observatory', 'atelier',
])
export const MOTION_LEVELS = Object.freeze(['full', 'subtle', 'off'])
export const VISUAL_STORAGE_KEY_GUEST = 'alaxee-visual:guest'

const LEGACY_VISUAL_PRESET_MIGRATION = Object.freeze({
  alaxee: 'nebula',
  aurora: 'nebula',
  solstice: 'ember',
  prism: 'nebula',
  nocturne: 'abyss',
  observatory: 'abyss',
  atelier: 'moonlit',
})

export const VISUAL_PRESETS = Object.freeze([
  { id: 'nebula', name: '星云漫游', nameEn: 'NEBULA DRIFT', description: '深靛蓝、灰紫与微光青绿交织，星云缓缓流转，轨道光纹若隐若现', colors: ['#8293c6', '#a28db8', '#6db5ad'] },
  { id: 'abyss', name: '深海潮汐', nameEn: 'ABYSSAL TIDE', description: '午夜海蓝、荧光青与缓慢扩散的水下光环', colors: ['#216875', '#4dbfba', '#9bd9d5'] },
  { id: 'ember', name: '暮光熔金', nameEn: 'EMBER DUSK', description: '石墨与暗铜相融，温暖光晕和稀疏浮动的余烬', colors: ['#a96550', '#d19b70', '#e3c5a0'] },
  { id: 'moonlit', name: '月雾庭园', nameEn: 'MOONLIT GARDEN', description: '雾银、鼠尾草绿与冷淡薰衣草色，轻盈有层次', colors: ['#aabac2', '#8fa99a', '#aca1c8'] },
])

export function createDefaultVisualPreferences() {
  return { version: 1, preset: 'nebula', motion: 'full', wallpaperRef: null, wallpaperOverlay: 0.42, wallpaperBlur: 0 }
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
    preset: LEGACY_VISUAL_PRESET_MIGRATION[source.preset] || (VISUAL_PRESET_IDS.includes(source.preset) ? source.preset : 'nebula'),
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
