const asRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

const readNumber = (values, index) => {
  if (!Array.isArray(values)) return null
  const value = values[index]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

const readTime = (values, index) => {
  if (!Array.isArray(values)) return '--:--'
  const value = values[index]
  if (typeof value !== 'string') return '--:--'
  const match = value.match(/T(\d{2}:\d{2})/)
  return match?.[1] || '--:--'
}

export function getWeatherDescription(code) {
  if (code === 0) return '晴朗'
  if ([1, 2].includes(code)) return '多云'
  if (code === 3) return '阴天'
  if ([45, 48].includes(code)) return '有雾'
  if ([51, 53, 55, 56, 57].includes(code)) return '毛毛雨'
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return '降雨'
  if ([71, 73, 75, 77, 85, 86].includes(code)) return '降雪'
  if ([95, 96, 99].includes(code)) return '雷雨'
  return '天气情况'
}

export function getWeatherEmoji(code) {
  if (code === 0) return '☀️'
  if ([1, 2].includes(code)) return '🌤️'
  if (code === 3) return '☁️'
  if ([45, 48].includes(code)) return '🌫️'
  if ([51, 53, 55, 56, 57].includes(code)) return '🌦️'
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return '🌧️'
  if ([71, 73, 75, 77, 85, 86].includes(code)) return '❄️'
  if ([95, 96, 99].includes(code)) return '⛈️'
  return '🌡️'
}

export function parseWeatherPayload(payload, city) {
  if (!asRecord(payload) || !asRecord(payload.current)) {
    throw new Error('天气服务返回的数据格式不正确。')
  }

  const current = payload.current
  const required = ['temperature_2m', 'apparent_temperature', 'weather_code', 'relative_humidity_2m', 'wind_speed_10m']
  if (required.some((key) => typeof current[key] !== 'number' || !Number.isFinite(current[key]))) {
    throw new Error('天气数据不完整，请稍后重试。')
  }

  const daily = asRecord(payload.daily) ? payload.daily : {}
  const dates = Array.isArray(daily.time) ? daily.time : []
  const today = typeof current.time === 'string' ? current.time.slice(0, 10) : ''
  const forecast = dates.slice(0, 5).flatMap((date, index) => {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return []
    const dateValue = new Date(`${date}T12:00:00`)
    if (Number.isNaN(dateValue.getTime())) return []
    const weatherCode = readNumber(daily.weather_code, index)
    const precipitation = readNumber(daily.precipitation_probability_max, index)
    return [{
      date,
      label: new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(dateValue),
      isToday: date === today,
      code: weatherCode ?? 0,
      emoji: getWeatherEmoji(weatherCode ?? 0),
      description: getWeatherDescription(weatherCode ?? 0),
      high: readNumber(daily.temperature_2m_max, index),
      low: readNumber(daily.temperature_2m_min, index),
      precipitation: precipitation === null ? null : Math.max(0, Math.min(100, Math.round(precipitation))),
    }]
  })

  const firstDay = forecast[0]
  return {
    temperature: current.temperature_2m,
    apparent: current.apparent_temperature,
    code: current.weather_code,
    humidity: Math.max(0, Math.min(100, Math.round(current.relative_humidity_2m))),
    wind: current.wind_speed_10m,
    city: typeof city === 'string' ? city : '',
    updatedAt: readTime([current.time], 0),
    todayHigh: firstDay?.high ?? null,
    todayLow: firstDay?.low ?? null,
    precipitation: firstDay?.precipitation ?? null,
    sunrise: readTime(daily.sunrise, 0),
    sunset: readTime(daily.sunset, 0),
    forecast,
  }
}
