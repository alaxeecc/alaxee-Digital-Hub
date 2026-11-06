import test from 'node:test'
import assert from 'node:assert/strict'
import {
  VISUAL_PRESETS,
  createDefaultVisualPreferences,
  getVisualPreset,
  normalizeVisualPreferences,
  readVisualPreferences,
  writeVisualPreferences,
} from '../src/lib/visual-preferences.mjs'

const accountId = '123e4567-e89b-42d3-a456-426614174000'
const fileId = '123e4567-e89b-42d3-a456-426614174001'

test('defines four primary visual directions and preserves six historical preset IDs', () => {
  assert.equal(VISUAL_PRESETS.length, 10)
  assert.deepEqual(VISUAL_PRESETS.slice(0, 4).map((item) => item.id), ['alaxee', 'abyss', 'ember', 'moonlit'])
  assert.deepEqual(VISUAL_PRESETS.slice(4).map((item) => item.id), ['aurora', 'solstice', 'prism', 'nocturne', 'observatory', 'atelier'])
  assert.equal(new Set(VISUAL_PRESETS.map((item) => item.id)).size, 10)
  assert.ok(VISUAL_PRESETS.every((item) => item.name.length > 0 && item.description.length > 0))
})

test('default visual preferences enable a lively but controllable theme', () => {
  assert.deepEqual(createDefaultVisualPreferences(), {
    version: 1, preset: 'alaxee', motion: 'full', wallpaperRef: null, wallpaperOverlay: 0.42, wallpaperBlur: 0,
  })
})

test('normalizes unknown preset and motion values safely', () => {
  const result = normalizeVisualPreferences({ preset: 'nope', motion: 'wild', wallpaperOverlay: 9, wallpaperBlur: -3 })
  assert.equal(result.preset, 'alaxee')
  assert.equal(result.motion, 'full')
  assert.equal(result.wallpaperOverlay, 0.82)
  assert.equal(result.wallpaperBlur, 0)
})

test('accepts only a wallpaper reference belonging to a valid storage path shape', () => {
  const valid = `storage:wallpapers/${accountId}/${fileId}.webp`
  assert.equal(normalizeVisualPreferences({ wallpaperRef: valid }).wallpaperRef, valid)
  assert.equal(normalizeVisualPreferences({ wallpaperRef: 'https://example.com/wallpaper.jpg' }).wallpaperRef, null)
  assert.equal(normalizeVisualPreferences({ wallpaperRef: `storage:wallpapers/${accountId}/private.png` }).wallpaperRef, null)
})

test('reads visual settings from the existing JSONB layout field', () => {
  const layout = { version: 2, activeTemplate: 'balanced', layouts: {}, visual: { preset: 'solstice', motion: 'subtle' } }
  assert.equal(readVisualPreferences(layout).preset, 'solstice')
  assert.equal(readVisualPreferences(layout).motion, 'subtle')
})

test('writes visual settings without removing workspace or layout profiles', () => {
  const original = { version: 2, activeTemplate: 'minimal', layouts: { minimal: { density: 'compact' } }, workspace: { favoriteBookmarkIds: ['a'] } }
  const updated = writeVisualPreferences(original, { preset: 'prism', motion: 'off' })
  assert.equal(updated.activeTemplate, 'minimal')
  assert.deepEqual(updated.workspace, original.workspace)
  assert.equal(updated.visual.preset, 'prism')
  assert.equal(original.visual, undefined)
})

test('falls back to the first preset when a preset lookup is unknown', () => {
  assert.equal(getVisualPreset('missing').id, 'alaxee')
})
