export type VisualPresetId = 'aurora' | 'solstice' | 'prism' | 'nocturne' | 'observatory' | 'atelier'
export type MotionLevel = 'full' | 'subtle' | 'off'
export type VisualJson = string | number | boolean | null | VisualJsonObject | VisualJson[]
export interface VisualJsonObject { [key: string]: VisualJson | undefined }
export interface VisualPreferences {
  version: 1
  preset: VisualPresetId
  motion: MotionLevel
  wallpaperRef: string | null
  wallpaperOverlay: number
  wallpaperBlur: number
}
export const VISUAL_PRESET_IDS: readonly VisualPresetId[]
export const MOTION_LEVELS: readonly MotionLevel[]
export const VISUAL_STORAGE_KEY_GUEST: string
export const VISUAL_PRESETS: ReadonlyArray<{ id: VisualPresetId; name: string; nameEn: string; description: string; colors: readonly string[] }>
export function createDefaultVisualPreferences(): VisualPreferences
export function normalizeVisualPreferences(input: unknown): VisualPreferences
export function readVisualPreferences(layoutValue: unknown): VisualPreferences
export function writeVisualPreferences(layoutValue: unknown, preferences: unknown): VisualJsonObject
export function getVisualPreset(presetId: unknown): (typeof VISUAL_PRESETS)[number]
