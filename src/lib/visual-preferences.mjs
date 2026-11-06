export const VISUAL_PRESET_IDS = Object.freeze(['alaxee', 'abyss', 'ember', 'moonlit', 'aurora', 'solstice', 'prism', 'nocturne', 'observatory', 'atelier'])
export const MOTION_LEVELS = Object.freeze(['full', 'subtle', 'off'])
export const VISUAL_STORAGE_KEY_GUEST = 'alaxee-visual:guest'

export const VISUAL_PRESETS = Object.freeze([
  { id: 'alaxee', name: '光谱共振', nameEn: 'ALAXEE RESONANCE', description: '墨色基底、矿物青与雾紫交汇，细腻的 X 形光谱轨迹', colors: ['#72b7b0', '#9388b4', '#d3b98a'] },
  { id: 'abyss', name: '深海潮汐', nameEn: 'ABYSSAL TIDE', description: '午夜海蓝、荧光青与缓慢扩散的水下光环', colors: ['#216875', '#4dbfba', '#9bd9d5'] },
  { id: 'ember', name: '暮光熔金', nameEn: 'EMBER DUSK', description: '石墨与暗铜相融，温暖光晕和稀疏浮动的余烬', colors: ['#a96550', '#d19b70', '#e3c5a0'] },
  { id: 'moonlit', name: '月雾庭园', nameEn: 'MOONLIT GARDEN', description: '雾银、鼠尾草绿与冷淡薰衣草色，轻盈有层次', colors: ['#aabac2', '#8fa99a', '#aca1c8'] },
  { id: 'aurora', name: '极光漫游', nameEn: 'AURORA', description: '蓝紫极光、流动光带与星尘微光', colors: ['#7c8cff', '#52d6d0', '#bd86ef'] },
  { id: 'solstice', name: '曦光', nameEn: 'SOLSTICE', description: '日出金色、暖橙光晕与柔和呼吸感', colors: ['#f3ad70', '#e98cac', '#e8d18b'] },
  { id: 'prism', name: '棱镜花园', nameEn: 'PRISM', description: '粉紫与青蓝折射，轻盈的玻璃质感', colors: ['#bd8df0', '#79cce4', '#f0a9cd'] },
  { id: 'nocturne', name: '深海夜航', nameEn: 'NOCTURNE', description: '深海蓝绿、缓慢波纹与克制的光点', colors: ['#45bdb4', '#488cbd', '#7b9cf0'] },
  { id: 'observatory', name: '信号图谱', nameEn: 'SIGNAL ATLAS', description: '精密测绘、信号路径与仪器化信息界面', colors: ['#071724', '#2a6570', '#dfbd7c'] },
  { id: 'atelier', name: '编辑画布', nameEn: 'EDITORIAL CANVAS', description: '出版物式排版、纸墨层次与克制的朱红标记', colors: ['#f0e8d8', '#292a25', '#c65b43'] },
])

export function createDefaultVisualPreferences() {
  return { version: 1, preset: 'alaxee', motion: 'full', wallpaperRef: null, wallpaperOverlay: 0.42, wallpaperBlur: 0 }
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
    preset: VISUAL_PRESET_IDS.includes(source.preset) ? source.preset : 'alaxee',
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
