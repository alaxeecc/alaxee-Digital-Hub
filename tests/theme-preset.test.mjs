import test from 'node:test'
import assert from 'node:assert/strict'

import {
  AX_THEME_IDS,
  THEME_PRESETS,
  isAxThemeId,
  readAxTheme,
  themeForHour,
  writeAxTheme,
} from '../src/lib/theme-preference.mjs'

test('四套预设与 kit tokens.css 的 data-ax-theme 取值一致', () => {
  assert.deepEqual([...AX_THEME_IDS], ['xi', 'dusk', 'glass', 'alaxee'])
  assert.equal(THEME_PRESETS.length, 4)
  for (const preset of THEME_PRESETS) {
    assert.ok(preset.name, `${preset.id} 缺少中文名`)
    assert.equal(preset.swatches.length, 3, `${preset.id} 应有 3 个色板`)
  }
})

test('isAxThemeId 只接受四个合法预设', () => {
  assert.equal(isAxThemeId('xi'), true)
  assert.equal(isAxThemeId('dusk'), true)
  assert.equal(isAxThemeId('dark'), false)
  assert.equal(isAxThemeId(''), false)
  assert.equal(isAxThemeId(null), false)
  assert.equal(isAxThemeId(undefined), false)
})

test('readAxTheme 对非法 layout 一律返回 null，不抛错', () => {
  assert.equal(readAxTheme(null), null)
  assert.equal(readAxTheme(undefined), null)
  assert.equal(readAxTheme('xi'), null)
  assert.equal(readAxTheme([1, 2]), null)
  assert.equal(readAxTheme({ axTheme: 'nope' }), null)
  assert.equal(readAxTheme({ axTheme: 'glass' }), 'glass')
})

test('writeAxTheme 不修改入参，且 system 会清除按键', () => {
  const original = { visual: { preset: 'nebula' }, axTheme: 'dusk' }
  const written = writeAxTheme(original, 'xi')
  assert.equal(written.axTheme, 'xi')
  assert.equal(written.visual.preset, 'nebula')
  assert.equal(original.axTheme, 'dusk', '不得修改入参')

  assert.equal('axTheme' in writeAxTheme(original, 'system'), false)
  // 非法 layout 也要能安全写
  assert.equal(writeAxTheme(null, 'glass').axTheme, 'glass')
})

test('themeForHour：19 点至次日 5 点为暮色，其余为晨粉', () => {
  for (const hour of [19, 20, 23, 0, 3, 4]) {
    assert.equal(themeForHour(hour), 'dusk', `${hour} 点应是 dusk`)
  }
  for (const hour of [5, 6, 12, 17, 18]) {
    assert.equal(themeForHour(hour), 'xi', `${hour} 点应是 xi`)
  }
})
