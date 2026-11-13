const pad = (value) => String(value).padStart(2, '0')

const SOLAR_TERMS = [
  '小寒', '大寒', '立春', '雨水', '惊蛰', '春分', '清明', '谷雨',
  '立夏', '小满', '芒种', '夏至', '小暑', '大暑', '立秋', '处暑',
  '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至',
]

// 1900-01-06 02:05 UTC plus the conventional minute offsets for each term.
const SOLAR_TERM_MINUTES = [
  0, 21208, 42467, 63836, 85337, 107014, 128867, 150921,
  173149, 195551, 218072, 240693, 263343, 285989, 308563, 331033,
  353350, 375494, 397447, 419210, 440795, 462224, 483532, 504758,
]

const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九']

export function formatLunarDay(value) {
  const day = Number(String(value ?? '').replace(/\D/g, ''))
  if (!Number.isInteger(day) || day < 1 || day > 30) return ''
  if (day <= 10) return `初${day === 10 ? '十' : DIGITS[day]}`
  if (day < 20) return `十${DIGITS[day - 10]}`
  if (day === 20) return '二十'
  if (day < 30) return `廿${DIGITS[day - 20]}`
  return '三十'
}

function getLunarParts(date) {
  try {
    const parts = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      month: 'long',
      day: 'numeric',
    }).formatToParts(date)
    const values = Object.fromEntries(
      parts.filter((part) => part.type === 'month' || part.type === 'day')
        .map((part) => [part.type, part.value]),
    )
    return { month: values.month ?? '', day: formatLunarDay(values.day) }
  } catch {
    return { month: '', day: '' }
  }
}

function isLunarNewYearsEve(date) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 12)
  const todayParts = getLunarParts(date)
  const nextParts = getLunarParts(next)
  return Boolean(todayParts.month && nextParts.month === '正月' && nextParts.day === '初一')
}

export function getSolarTerm(date) {
  const year = date.getFullYear()
  const localKey = `${year}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  for (let index = 0; index < 24; index += 1) {
    const instant = Date.UTC(1900, 0, 6, 2, 5)
      + 31556925974.7 * (year - 1900)
      + SOLAR_TERM_MINUTES[index] * 60_000
    const localDate = new Date(instant)
    const key = `${localDate.getFullYear()}-${pad(localDate.getMonth() + 1)}-${pad(localDate.getDate())}`
    if (key === localKey) return SOLAR_TERMS[index]
  }
  return ''
}

export function getCalendarEvent(date) {
  const month = date.getMonth() + 1
  const day = date.getDate()
  const solarKey = `${month}-${day}`
  const fixedHolidays = {
    '1-1': '元旦',
    '5-1': '劳动节',
    '10-1': '国庆节',
    '12-25': '圣诞节',
  }

  if (isLunarNewYearsEve(date)) return '除夕'

  const lunar = getLunarParts(date)
  const lunarKey = `${lunar.month}-${lunar.day}`
  const lunarHolidays = {
    '正月-初一': '春节',
    '正月-十五': '元宵节',
    '五月-初五': '端午节',
    '七月-初七': '七夕',
    '八月-十五': '中秋节',
    '九月-初九': '重阳节',
    '腊月-初八': '腊八节',
    '腊月-廿三': '小年',
    '腊月-廿四': '小年',
  }

  return lunarHolidays[lunarKey] || fixedHolidays[solarKey] || getSolarTerm(date)
}
