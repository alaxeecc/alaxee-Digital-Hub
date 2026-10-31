<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ArrowUpRight, CloudSun, Code2, Globe2, Search, Sparkles } from '@lucide/vue'
import { supabase } from '../lib/supabase'
import { useAuth } from '../stores/auth'
import type { SearchProvider } from '../lib/database.types'

type Bookmark = { id: string; title: string; url: string; icon: string; category: string }
type WeatherResult = { temperature: number; apparent: number; code: number; humidity: number; wind: number; city: string }

const { user, isLoggedIn } = useAuth()
const now = ref(new Date())
let clockTimer: number | undefined
const query = ref('')
const provider = ref<SearchProvider>('google')
const bookmarks = ref<Bookmark[]>([])
const weatherCity = ref('')
const weatherInput = ref('')
const weather = ref<WeatherResult | null>(null)
const weatherBusy = ref(false)
const weatherError = ref('')
const greeting = computed(() => {
  const hour = now.value.getHours()
  if (hour < 6) return '夜深了，注意休息。'
  if (hour < 11) return '早上好，开启今天的节奏。'
  if (hour < 14) return '中午好，记得适当休息。'
  if (hour < 18) return '下午好，继续保持状态。'
  return '晚上好，今天也辛苦了。'
})
const dateLabel = computed(() => new Intl.DateTimeFormat('zh-CN', { weekday: 'long', month: 'long', day: 'numeric' }).format(now.value))
const timeLabel = computed(() => new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(now.value))
const searchUrls: Record<string, string> = {
  google: 'https://www.google.com/search?q=',
  bing: 'https://www.bing.com/search?q=',
  baidu: 'https://www.baidu.com/s?wd=',
  duckduckgo: 'https://duckduckgo.com/?q=',
}

function submitSearch() {
  const value = query.value.trim()
  if (!value) return
  const looksLikeUrl = /^(https?:\/\/|[\w-]+\.[a-z]{2,})(\/.*)?$/i.test(value)
  const destination = looksLikeUrl
    ? (value.startsWith('http') ? value : `https://${value}`)
    : `${searchUrls[provider.value] || searchUrls.google}${encodeURIComponent(value)}`
  window.open(destination, '_blank', 'noopener,noreferrer')
  query.value = ''
}

function changeProvider(value: SearchProvider) {
  provider.value = value
  if (user.value) void persistSetting({ search_provider: value })
  else localStorage.setItem('alaxee-search-provider:guest', value)
}

function onProviderChange(event: Event) {
  const target = event.target
  if (target instanceof HTMLSelectElement && ['google', 'bing', 'baidu', 'duckduckgo'].includes(target.value)) changeProvider(target.value as SearchProvider)
}

async function loadPersonalSettings() {
  if (!isLoggedIn.value || !user.value) return
  const [bookmarkResult, settingsResult] = await Promise.all([
    supabase.from('bookmarks').select('id,title,url,icon,category').eq('user_id', user.value.id).order('sort_order'),
    supabase.from('user_settings').select('search_provider,weather_city').eq('user_id', user.value.id).maybeSingle(),
  ])
  if (!bookmarkResult.error && bookmarkResult.data) bookmarks.value = bookmarkResult.data as Bookmark[]
  if (!settingsResult.error && settingsResult.data) {
    provider.value = settingsResult.data.search_provider || provider.value
    if (settingsResult.data.weather_city) {
      weatherCity.value = settingsResult.data.weather_city
      await loadWeather(settingsResult.data.weather_city)
    }
  }
}

async function persistSetting(patch: { search_provider?: SearchProvider; weather_city?: string }) {
  if (!user.value) return
  const { error } = await supabase.from('user_settings').update(patch).eq('user_id', user.value.id)
  if (error) console.warn('Could not sync preference:', error.message)
}

async function loadWeather(city: string) {
  const cleanCity = city.trim()
  if (!cleanCity) return
  weatherBusy.value = true
  weatherError.value = ''
  try {
    const geoResponse = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&language=zh&format=json`)
    if (!geoResponse.ok) throw new Error('城市查询服务暂时不可用。')
    const geo = await geoResponse.json() as { results?: Array<{ name: string; latitude: number; longitude: number; country?: string; admin1?: string }> }
    const place = geo.results?.[0]
    if (!place) throw new Error('没有找到这个城市，请尝试更具体的名称。')
    const forecastResponse = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto`)
    if (!forecastResponse.ok) throw new Error('天气服务暂时不可用。')
    const data = await forecastResponse.json() as { current: { temperature_2m: number; relative_humidity_2m: number; apparent_temperature: number; weather_code: number; wind_speed_10m: number } }
    weather.value = { temperature: data.current.temperature_2m, apparent: data.current.apparent_temperature, code: data.current.weather_code, humidity: data.current.relative_humidity_2m, wind: data.current.wind_speed_10m, city: [place.name, place.admin1, place.country].filter(Boolean).join(' · ') }
    weatherCity.value = cleanCity
    if (user.value) void persistSetting({ weather_city: cleanCity })
    else localStorage.setItem('alaxee-weather-city:guest', cleanCity)
    weatherInput.value = ''
  } catch (err) {
    weatherError.value = err instanceof Error ? err.message : '天气查询失败。'
  } finally {
    weatherBusy.value = false
  }
}

function weatherText(code: number) {
  if (code === 0) return '晴朗'
  if ([1, 2].includes(code)) return '多云'
  if (code === 3) return '阴天'
  if ([45, 48].includes(code)) return '有雾'
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return '降雨'
  if ([71, 73, 75, 85, 86].includes(code)) return '降雪'
  if ([95, 96, 99].includes(code)) return '雷雨'
  return '天气情况'
}

onMounted(async () => {
  clockTimer = window.setInterval(() => { now.value = new Date() }, 1000)
  if (isLoggedIn.value) {
    await loadPersonalSettings()
  } else {
    const savedProvider = localStorage.getItem('alaxee-search-provider:guest')
    provider.value = savedProvider && ['google', 'bing', 'baidu', 'duckduckgo'].includes(savedProvider)
      ? savedProvider as SearchProvider
      : 'google'
    weatherCity.value = localStorage.getItem('alaxee-weather-city:guest') || ''
    if (weatherCity.value) await loadWeather(weatherCity.value)
  }
})
onUnmounted(() => { if (clockTimer) window.clearInterval(clockTimer) })
</script>

<template>
  <section class="home-view">
    <div class="hero-row">
      <div class="hero-copy">
        <div class="eyebrow"><span class="pulse-dot"></span> YOUR PERSONAL DIGITAL SPACE</div>
        <h1 class="clock-display">{{ timeLabel }}</h1>
        <p class="date-line">{{ dateLabel }}</p>
        <h2 class="greeting">{{ isLoggedIn ? `欢迎回来，${user?.user_metadata?.display_name || user?.email?.split('@')[0] || '朋友'}` : '欢迎来到 Alaxee Start' }}</h2>
        <p class="greeting-sub">{{ isLoggedIn ? '你的空间已经准备好了。' : greeting }}</p>
      </div>
      <div class="weather-card glass-panel">
        <div class="section-kicker"><CloudSun :size="16" /> WEATHER</div>
        <template v-if="weather">
          <div class="weather-main"><strong>{{ Math.round(weather.temperature) }}°</strong><span>{{ weatherText(weather.code) }}</span></div>
          <p class="weather-city">{{ weather.city }}</p>
          <div class="weather-meta"><span>体感 {{ Math.round(weather.apparent) }}°</span><span>湿度 {{ weather.humidity }}%</span><span>风速 {{ Math.round(weather.wind) }} km/h</span></div>
        </template>
        <template v-else>
          <p class="weather-empty">输入城市，查看当地实时天气。</p>
        </template>
        <form class="weather-search" @submit.prevent="loadWeather(weatherInput)">
          <input v-model="weatherInput" aria-label="天气城市" placeholder="输入城市，例如 Shanghai" />
          <button type="submit" :disabled="weatherBusy">{{ weatherBusy ? '查询中' : '查询' }}</button>
        </form>
        <p v-if="weatherError" class="inline-error">{{ weatherError }}</p>
      </div>
    </div>

    <form class="search-panel glass-panel" @submit.prevent="submitSearch">
      <Search :size="21" class="search-icon" />
      <input v-model="query" autofocus placeholder="搜索网页，或直接输入网址…" aria-label="搜索网页或输入网址" />
      <select :value="provider" aria-label="搜索引擎" @change="onProviderChange">
        <option value="google">Google</option><option value="bing">Bing</option><option value="baidu">百度</option><option value="duckduckgo">DuckDuckGo</option>
      </select>
      <button type="submit" class="search-submit" aria-label="搜索"><ArrowUpRight :size="20" /></button>
    </form>

    <section class="shortcut-section">
      <div class="section-heading"><div><span class="eyebrow">QUICK ACCESS</span><h3>快捷入口</h3></div><RouterLink v-if="isLoggedIn" to="/workspace" class="subtle-link">管理入口 <ArrowUpRight :size="14" /></RouterLink><RouterLink v-else to="/login" class="subtle-link">登录以同步个人入口 <ArrowUpRight :size="14" /></RouterLink></div>
      <div v-if="isLoggedIn && bookmarks.length" class="shortcut-grid">
        <a v-for="item in bookmarks.slice(0, 8)" :key="item.id" class="shortcut-card glass-panel" :href="item.url" target="_blank" rel="noopener noreferrer"><span class="shortcut-icon">{{ item.icon || '↗' }}</span><span class="shortcut-title">{{ item.title }}</span><ArrowUpRight :size="14" class="shortcut-arrow" /></a>
      </div>
      <div v-else class="guest-shortcuts">
        <a class="shortcut-card glass-panel" href="https://github.com" target="_blank" rel="noopener noreferrer"><span class="shortcut-icon"><Code2 :size="23" /></span><span class="shortcut-title">GitHub</span><ArrowUpRight :size="14" class="shortcut-arrow" /></a>
        <a class="shortcut-card glass-panel" href="https://www.wikipedia.org" target="_blank" rel="noopener noreferrer"><span class="shortcut-icon"><Globe2 :size="23" /></span><span class="shortcut-title">Wikipedia</span><ArrowUpRight :size="14" class="shortcut-arrow" /></a>
        <a class="shortcut-card glass-panel" href="https://chatgpt.com" target="_blank" rel="noopener noreferrer"><span class="shortcut-icon"><Sparkles :size="23" /></span><span class="shortcut-title">AI Assistant</span><ArrowUpRight :size="14" class="shortcut-arrow" /></a>
        <RouterLink class="shortcut-card glass-panel add-shortcut" :to="isLoggedIn ? '/workspace' : '/register'"><span class="shortcut-icon">＋</span><span class="shortcut-title">添加个人入口</span></RouterLink>
      </div>
    </section>

    <section class="bottom-strip">
      <div class="bottom-copy"><span class="eyebrow">A QUIETER WAY TO START</span><p>{{ isLoggedIn ? '你的任务、笔记和个人设置都保存在自己的账户中。' : '登录后创建属于自己的工作台。访客不会看到其他人的个人资料。' }}</p></div>
      <RouterLink v-if="isLoggedIn" to="/workspace" class="primary-button compact">进入工作台 <ArrowUpRight :size="16" /></RouterLink>
      <RouterLink v-else to="/login" class="primary-button compact">登录 / 创建账户 <ArrowUpRight :size="16" /></RouterLink>
    </section>
  </section>
</template>
