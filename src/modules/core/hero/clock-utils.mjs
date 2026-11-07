const TIME_FORMATTER = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
const DATE_FORMATTER = new Intl.DateTimeFormat('zh-CN', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
})
const MINUTE_MS = 60_000
const TIMER_ALIGNMENT_OFFSET_MS = 25

/**
 * Formats all labels shown by the Hero clock. Intl formatters are created once
 * per module rather than on every Home page update.
 */
export function getHeroClockDisplay(now) {
  const hour = now.getHours()
  let greeting
  if (hour < 6) greeting = '夜深了，注意休息。'
  else if (hour < 11) greeting = '早上好，开启今天的节奏。'
  else if (hour < 14) greeting = '中午好，记得适当休息。'
  else if (hour < 18) greeting = '下午好，继续保持状态。'
  else greeting = '晚上好，今天也辛苦了。'

  return {
    timeLabel: TIME_FORMATTER.format(now),
    dateLabel: DATE_FORMATTER.format(now),
    greeting,
  }
}

/**
 * Aligns the next update just after the next minute boundary to avoid a stale
 * label when the timer is scheduled slightly before the system clock boundary.
 */
export function getDelayUntilNextMinute(nowMs = Date.now()) {
  return MINUTE_MS - (nowMs % MINUTE_MS) + TIMER_ALIGNMENT_OFFSET_MS
}
