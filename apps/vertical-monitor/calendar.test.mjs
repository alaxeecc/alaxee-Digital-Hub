import test from 'node:test'
import assert from 'node:assert/strict'
import { formatLunarDay, getCalendarEvent, getSolarTerm } from './calendar.js'

const day = (value) => new Date(value + 'T12:00:00')

test('formats numeric lunar day values', () => {
  assert.equal(formatLunarDay('1'), '初一')
  assert.equal(formatLunarDay('10'), '初十')
  assert.equal(formatLunarDay('15'), '十五')
  assert.equal(formatLunarDay('20'), '二十')
  assert.equal(formatLunarDay('23'), '廿三')
  assert.equal(formatLunarDay('30'), '三十')
  assert.equal(formatLunarDay('31'), '')
})

test('recognizes lunar festivals and New Year eve', () => {
  assert.equal(getCalendarEvent(day('2026-02-16')), '除夕')
  assert.equal(getCalendarEvent(day('2026-02-17')), '春节')
  assert.equal(getCalendarEvent(day('2026-06-19')), '端午节')
  assert.equal(getCalendarEvent(day('2026-09-25')), '中秋节')
})

test('recognizes fixed holidays and solar terms', () => {
  assert.equal(getCalendarEvent(day('2026-12-25')), '圣诞节')
  assert.equal(getSolarTerm(day('2026-03-20')), '春分')
  assert.equal(getSolarTerm(day('2026-04-05')), '清明')
})

test('omits event labels on ordinary dates', () => {
  assert.equal(getCalendarEvent(day('2026-11-14')), '')
})
