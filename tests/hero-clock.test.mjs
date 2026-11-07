import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getDelayUntilNextMinute,
  getHeroClockDisplay,
} from '../src/modules/core/hero/clock-utils.mjs'

test('formats the Hero clock to minute precision', () => {
  const first = getHeroClockDisplay(new Date(2026, 10, 8, 9, 24, 2))
  const second = getHeroClockDisplay(new Date(2026, 10, 8, 9, 24, 58))
  const nextMinute = getHeroClockDisplay(new Date(2026, 10, 8, 9, 25, 0))

  assert.match(first.timeLabel, /^\d{2}:\d{2}$/)
  assert.equal(first.timeLabel, second.timeLabel)
  assert.notEqual(first.timeLabel, nextMinute.timeLabel)
})

test('keeps date and localized greeting behavior', () => {
  assert.equal(getHeroClockDisplay(new Date(2026, 10, 8, 5, 0)).greeting, '夜深了，注意休息。')
  assert.equal(getHeroClockDisplay(new Date(2026, 10, 8, 8, 0)).greeting, '早上好，开启今天的节奏。')
  assert.equal(getHeroClockDisplay(new Date(2026, 10, 8, 12, 0)).greeting, '中午好，记得适当休息。')
  assert.equal(getHeroClockDisplay(new Date(2026, 10, 8, 15, 0)).greeting, '下午好，继续保持状态。')
  assert.equal(getHeroClockDisplay(new Date(2026, 10, 8, 20, 0)).greeting, '晚上好，今天也辛苦了。')
  assert.ok(getHeroClockDisplay(new Date(2026, 10, 8, 9, 0)).dateLabel.length > 0)
})

test('schedules the next update immediately after the next minute boundary', () => {
  assert.equal(getDelayUntilNextMinute(0), 60_025)
  assert.equal(getDelayUntilNextMinute(1_234), 58_791)
  assert.equal(getDelayUntilNextMinute(59_999), 26)
  assert.equal(getDelayUntilNextMinute(60_000), 60_025)
})
