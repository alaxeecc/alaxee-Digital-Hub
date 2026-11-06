<script setup lang="ts">
import { CloudSun, RefreshCw } from '@lucide/vue'
import { resetPointerSurface, updatePointerSurface } from '../../../lib/pointer-surface'
import { getWeatherDescription, getWeatherEmoji, type WeatherSnapshot } from '../../../lib/weather-utils.mjs'

const props = defineProps<{
  weather: WeatherSnapshot | null
  weatherCity: string
  weatherBusy: boolean
  weatherError: string
  input: string
}>()

const emit = defineEmits<{
  (event: 'refresh'): void
  (event: 'search', city: string): void
  (event: 'update:input', value: string): void
}>()

function updateInput(event: Event) {
  emit('update:input', (event.target as HTMLInputElement).value)
}

function submitSearch() {
  emit('search', props.input)
}
</script>

<template>
  <div class="weather-card glass-panel" @pointermove="updatePointerSurface" @pointerleave="resetPointerSurface">
    <span class="weather-pointer-aura" aria-hidden="true"></span>
    <div class="weather-heading">
      <div class="section-kicker"><CloudSun :size="16" /> WEATHER</div>
      <button
        class="weather-refresh"
        type="button"
        aria-label="刷新天气"
        title="刷新天气"
        :disabled="weatherBusy || !weatherCity"
        @click="emit('refresh')"
      >
        <RefreshCw :size="14" :class="{ spinning: weatherBusy }" />
      </button>
    </div>

    <template v-if="weather">
      <div class="weather-current-row">
        <span class="weather-current-emoji" aria-hidden="true">{{ getWeatherEmoji(weather.code) }}</span>
        <div class="weather-current-copy">
          <div class="weather-main">
            <strong>{{ Math.round(weather.temperature) }}°</strong>
            <span>{{ getWeatherDescription(weather.code) }}</span>
          </div>
          <div class="weather-high-low">
            <span v-if="weather.todayHigh !== null">高 {{ Math.round(weather.todayHigh) }}°</span>
            <span v-if="weather.todayLow !== null">低 {{ Math.round(weather.todayLow) }}°</span>
            <span v-if="weather.precipitation !== null">降水 {{ weather.precipitation }}%</span>
          </div>
        </div>
      </div>

      <p class="weather-city">
        <span>{{ weather.city }}</span>
        <small>更新于 {{ weather.updatedAt }}</small>
      </p>

      <details class="weather-details">
        <summary>天气详情 · 未来 5 日 · 修改城市</summary>
        <div class="weather-details-body">
          <div class="weather-meta">
            <span>体感 {{ Math.round(weather.apparent) }}°</span>
            <span>湿度 {{ weather.humidity }}%</span>
            <span>风速 {{ Math.round(weather.wind) }} km/h</span>
          </div>
          <div class="weather-sun-times">
            <span>日出 {{ weather.sunrise }}</span>
            <span>日落 {{ weather.sunset }}</span>
          </div>
          <div v-if="weather.forecast.length" class="weather-forecast" aria-label="未来天气预报">
            <div
              v-for="day in weather.forecast"
              :key="day.date"
              class="weather-forecast-day"
              :class="{ today: day.isToday }"
            >
              <span>{{ day.isToday ? '今天' : day.label }}</span>
              <span class="forecast-emoji">{{ day.emoji }}</span>
              <strong>{{ day.high === null ? '—' : `${Math.round(day.high)}°` }}</strong>
              <small>{{ day.low === null ? '—' : `${Math.round(day.low)}°` }}</small>
            </div>
          </div>
          <form class="weather-search" @submit.prevent="submitSearch">
            <input
              :value="input"
              aria-label="天气城市"
              placeholder="输入城市，例如 Shanghai"
              @input="updateInput"
            />
            <button type="submit" :disabled="weatherBusy">{{ weatherBusy ? '查询中' : '查询城市' }}</button>
          </form>
        </div>
      </details>
    </template>
    <template v-else>
      <div class="weather-current-row weather-placeholder" aria-hidden="true">
        <span class="weather-current-emoji">☁️</span>
        <div class="weather-current-copy">
          <div class="weather-main"><strong>—°</strong><span>{{ weatherBusy ? '正在获取天气…' : '等待天气数据' }}</span></div>
          <div class="weather-high-low"><span>高 —°</span><span>低 —°</span></div>
        </div>
      </div>
      <p class="weather-city weather-placeholder-city">
        {{ weatherBusy ? '正在读取当地天气' : (weatherCity || '输入城市以查看天气') }}
      </p>
      <form class="weather-search" @submit.prevent="submitSearch">
        <input
          :value="input"
          aria-label="天气城市"
          placeholder="输入城市，例如 Shanghai"
          @input="updateInput"
        />
        <button type="submit" :disabled="weatherBusy">{{ weatherBusy ? '查询中' : '查询城市' }}</button>
      </form>
    </template>
    <p v-if="weatherError" class="inline-error">{{ weatherError }}</p>
  </div>
</template>
