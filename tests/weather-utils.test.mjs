import test from 'node:test'
import assert from 'node:assert/strict'
import { getWeatherDescription, getWeatherEmoji, parseWeatherPayload } from '../src/lib/weather-utils.mjs'

test('weather codes map to readable Chinese descriptions', () => {
  assert.equal(getWeatherDescription(0), '晴朗')
  assert.equal(getWeatherDescription(2), '多云')
  assert.equal(getWeatherDescription(45), '有雾')
  assert.equal(getWeatherDescription(53), '毛毛雨')
  assert.equal(getWeatherDescription(63), '降雨')
  assert.equal(getWeatherDescription(73), '降雪')
  assert.equal(getWeatherDescription(95), '雷雨')
  assert.equal(getWeatherDescription(999), '天气情况')
})

test('weather codes map to a stable icon set', () => {
  assert.equal(getWeatherEmoji(0), '☀️')
  assert.equal(getWeatherEmoji(3), '☁️')
  assert.equal(getWeatherEmoji(61), '🌧️')
  assert.equal(getWeatherEmoji(71), '❄️')
  assert.equal(getWeatherEmoji(99), '⛈️')
})

test('weather payload is normalized and daily forecast is parsed', () => {
  const result = parseWeatherPayload({
    current: {
      time: '2026-10-31T14:25',
      temperature_2m: 21.4,
      apparent_temperature: 20.1,
      weather_code: 2,
      relative_humidity_2m: 68.4,
      wind_speed_10m: 9.8,
    },
    daily: {
      time: ['2026-10-31', '2026-11-01', '2026-11-02'],
      weather_code: [2, 61, 0],
      temperature_2m_max: [24.2, 18.1, 20.7],
      temperature_2m_min: [14.4, 11.2, 12.3],
      precipitation_probability_max: [18, 110, 0],
      sunrise: ['2026-10-31T06:42', '2026-11-01T06:43', '2026-11-02T06:44'],
      sunset: ['2026-10-31T17:23', '2026-11-01T17:22', '2026-11-02T17:21'],
    },
  }, 'Seoul · Korea')

  assert.equal(result.city, 'Seoul · Korea')
  assert.equal(result.temperature, 21.4)
  assert.equal(result.humidity, 68)
  assert.equal(result.updatedAt, '14:25')
  assert.equal(result.todayHigh, 24.2)
  assert.equal(result.todayLow, 14.4)
  assert.equal(result.precipitation, 18)
  assert.equal(result.sunrise, '06:42')
  assert.equal(result.sunset, '17:23')
  assert.equal(result.forecast.length, 3)
  assert.equal(result.forecast[0].isToday, true)
  assert.equal(result.forecast[1].isToday, false)
  assert.equal(result.forecast[1].precipitation, 100)
  assert.equal(result.forecast[1].description, '降雨')
})

test('weather payload tolerates missing optional forecast fields', () => {
  const result = parseWeatherPayload({
    current: {
      time: '2026-10-31T08:00',
      temperature_2m: 10,
      apparent_temperature: 8,
      weather_code: 0,
      relative_humidity_2m: 45,
      wind_speed_10m: 3,
    },
  }, 'Test City')
  assert.equal(result.forecast.length, 0)
  assert.equal(result.todayHigh, null)
  assert.equal(result.sunrise, '--:--')
})

test('weather payload rejects missing required current measurements', () => {
  assert.throws(
    () => parseWeatherPayload({ current: { temperature_2m: 12 } }, 'Test City'),
    /天气数据不完整/,
  )
})
