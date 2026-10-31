export type ForecastDay = {
  date: string
  label: string
  isToday: boolean
  code: number
  emoji: string
  description: string
  high: number | null
  low: number | null
  precipitation: number | null
}

export type WeatherSnapshot = {
  temperature: number
  apparent: number
  code: number
  humidity: number
  wind: number
  city: string
  updatedAt: string
  todayHigh: number | null
  todayLow: number | null
  precipitation: number | null
  sunrise: string
  sunset: string
  forecast: ForecastDay[]
}

export function getWeatherDescription(code: number): string
export function getWeatherEmoji(code: number): string
export function parseWeatherPayload(payload: unknown, city: string): WeatherSnapshot
