/**
 * `theme-preference.mjs` 的类型声明。
 *
 * 该模块保持纯 JS（.mjs），以便 `node --test` 无需编译即可导入，
 * 与 visual-preferences.mjs 的处理方式一致。
 */

export type AxThemeId = 'xi' | 'dusk' | 'glass' | 'alaxee'
export type AxThemeSource = AxThemeId | 'system' | 'light' | 'dark'

export interface ThemePreset {
  readonly id: AxThemeId
  readonly name: string
  readonly description: string
  readonly swatches: readonly string[]
}

export const THEME_PRESETS: readonly ThemePreset[]
export const AX_THEME_IDS: readonly AxThemeId[]

export function isAxThemeId(value: unknown): value is AxThemeId

/** 从 layout JSON 里读回精确预设；没有或非法都返回 null。 */
export function readAxTheme(layoutValue: unknown): AxThemeId | null

/** 把预设写进 layout JSON（不改原对象）；'system' 等非预设值会清除该键。 */
export function writeAxTheme(layoutValue: unknown, theme: AxThemeSource): Record<string, unknown>

/** 19–5 点返回 dusk，其余返回 xi。不传 hour 时取当前本地时间。 */
export function themeForHour(hour?: number): AxThemeId
