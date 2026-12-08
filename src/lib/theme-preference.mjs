/**
 * 主题偏好的持久化与元数据。
 *
 * 为什么单独拆一个 .mjs：
 *  - 无浏览器也能被 `node --test` 直接导入测试（与 visual-preferences.mjs 一致）；
 *  - `user_settings.theme` 列有 `check (theme in ('dark','light','system'))` 约束，
 *    四套预设无法原样入库，精确值必须藏在 layout JSON 里；
 *  - 组件里三处（App.vue / SettingsPage.vue）需要同一套读写规则，避免漂移。
 */

/** 四套预设的展示信息，与 alaxee-kit 的 tokens.css 一一对应。 */
export const THEME_PRESETS = Object.freeze([
  {
    id: 'xi',
    name: '曦·晨粉',
    description: '暖白、玫瑰与蜜桃，白天最舒服的一档',
    swatches: ['#FAF6F4', '#E880BE', '#FFD9A8'],
  },
  {
    id: 'dusk',
    name: '暮·梅子',
    description: '梅子黑配粉调高光，入夜后的默认',
    swatches: ['#141013', '#EE8AB6', '#FFC9A4'],
  },
  {
    id: 'glass',
    name: '夜·磨砂',
    description: '深色玻璃与强模糊，适合配自定义壁纸',
    swatches: ['#1A1416', '#D98E9E', '#F3EDE7'],
  },
  {
    id: 'alaxee',
    name: '夜空蓝紫',
    description: '原版 V11 的星空渐变，情绪最浓',
    swatches: ['#0C1024', '#E880BE', '#FFD9A8'],
  },
])

export const AX_THEME_IDS = Object.freeze(THEME_PRESETS.map((preset) => preset.id))

/** layout JSON 里的键名。故意用 axTheme 而不是 theme，避免和旧字段撞车。 */
const LAYOUT_KEY = 'axTheme'

export function isAxThemeId(value) {
  return typeof value === 'string' && AX_THEME_IDS.includes(value)
}

export function readAxTheme(layoutValue) {
  if (!layoutValue || typeof layoutValue !== 'object' || Array.isArray(layoutValue)) return null
  return isAxThemeId(layoutValue[LAYOUT_KEY]) ? layoutValue[LAYOUT_KEY] : null
}

export function writeAxTheme(layoutValue, theme) {
  const base = layoutValue && typeof layoutValue === 'object' && !Array.isArray(layoutValue)
    ? { ...layoutValue }
    : {}
  // 非预设值（例如 'system'）不落盘：跟随系统/时段应该是「没有覆盖」的状态
  if (isAxThemeId(theme)) base[LAYOUT_KEY] = theme
  else delete base[LAYOUT_KEY]
  return base
}

/**
 * 按时段给出默认预设：19 点至次日 5 点用暮色，其余时间用晨粉。
 * 这是 index.html 里 `data-ax-theme="auto"` 的同一套规则，
 * 用于「跟随时段」选项与首次访问。
 */
export function themeForHour(hour) {
  const h = Number.isFinite(hour) ? Math.max(0, Math.floor(hour)) : new Date().getHours()
  return h >= 19 || h < 5 ? 'dusk' : 'xi'
}
