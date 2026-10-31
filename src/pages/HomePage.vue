<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  ArrowDown, ArrowUpRight, Check, ChevronDown, ChevronUp, CloudSun,
  Eye, EyeOff, GripVertical, Search, SlidersHorizontal,
  Sparkles, X, RefreshCw,
} from '@lucide/vue'
import { supabase } from '../lib/supabase'
import { useAuth } from '../stores/auth'
import type { Json, SearchProvider } from '../lib/database.types'
import { getWeatherDescription, getWeatherEmoji, parseWeatherPayload, type WeatherSnapshot } from '../lib/weather-utils.mjs'
import {
  cloneLayout, createLayout, createLayoutSettings, moveWidget, normalizeLayout, normalizeLayoutSettings,
  saveLayoutProfile, switchLayoutTemplate, widgetLabels,
  type DashboardLayout, type DashboardLayoutSettings, type DashboardWidget, type LayoutTemplate, type WidgetId, type WidgetSpan,
} from '../lib/layout'
import {
  createWorkspacePreferences, formatDueDate, normalizeWorkspacePreferences, readWorkspacePreferences, recordRecentBookmark, rankBookmarks, selectFocusTodos,
  WORKSPACE_PREFERENCES_GUEST_KEY, type FocusTodo, type WorkspacePreferences,
} from '../lib/workspace-preferences'

type Bookmark = { id: string; title: string; url: string; icon: string; category: string }
type HomeNote = { id: string; title: string; content: string; is_pinned: boolean; updated_at: string }

const { user, isLoggedIn } = useAuth()
const now = ref(new Date())
let clockTimer: number | undefined
const query = ref('')
const provider = ref<SearchProvider>('google')
const bookmarks = ref<Bookmark[]>([])
const homeTodos = ref<FocusTodo[]>([])
const homeNotes = ref<HomeNote[]>([])
const workspacePreferences = ref<WorkspacePreferences>(createWorkspacePreferences())
const weatherCity = ref('')
const weatherInput = ref('')
const weather = ref<WeatherSnapshot | null>(null)
const weatherBusy = ref(false)
const weatherError = ref('')
let weatherRequestSequence = 0
const editorOpen = ref(false)
const savingLayout = ref(false)
const layoutMessage = ref('')
const layoutError = ref('')
const layout = ref<DashboardLayout>(createLayout())
const draftLayout = ref<DashboardLayout>(createLayout())
const layoutProfiles = ref<DashboardLayoutSettings>(createLayoutSettings())
const layoutMetadata = ref<Record<string, unknown>>({})
const draftLayoutProfiles = ref<DashboardLayoutSettings>(createLayoutSettings())
const draggedWidgetId = ref<WidgetId | null>(null)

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
const visibleWidgets = computed(() => layout.value.widgets.filter((widget) => widget.visible))
const draftVisibleWidgets = computed(() => draftLayout.value.widgets.filter((widget) => widget.visible))
const searchUrls: Record<SearchProvider, string> = {
  google: 'https://www.google.com/search?q=',
  bing: 'https://www.bing.com/search?q=',
  baidu: 'https://www.baidu.com/s?wd=',
  duckduckgo: 'https://duckduckgo.com/?q=',
}
const guestBookmarks: Bookmark[] = [
  { id: 'guest-github', title: 'GitHub', url: 'https://github.com', icon: '⌘', category: 'Development' },
  { id: 'guest-chatgpt', title: 'ChatGPT', url: 'https://chatgpt.com', icon: '✳', category: 'AI' },
  { id: 'guest-youtube', title: 'YouTube', url: 'https://youtube.com', icon: '▶', category: 'Media' },
  { id: 'guest-wiki', title: 'Wikipedia', url: 'https://www.wikipedia.org', icon: '◎', category: 'Reading' },
]
const displayedBookmarks = computed(() => isLoggedIn.value
  ? rankBookmarks(bookmarks.value, workspacePreferences.value).slice(0, 8)
  : guestBookmarks)
const focusTodos = computed(() => selectFocusTodos(homeTodos.value, 3))
const pinnedNotes = computed(() => homeNotes.value.filter((note) => note.is_pinned).slice(0, 2))
const favoriteCount = computed(() => workspacePreferences.value.favoriteBookmarkIds.filter((id) => bookmarks.value.some((item) => item.id === id)).length)

function isFavoriteBookmark(bookmarkId: string) {
  return workspacePreferences.value.favoriteBookmarkIds.includes(bookmarkId)
}

function isRecentBookmark(bookmarkId: string) {
  return workspacePreferences.value.recentBookmarks.some((item) => item.id === bookmarkId)
}
const templateOptions: LayoutTemplate[] = ['balanced', 'minimal', 'dashboard']
const templateDescriptions: Record<LayoutTemplate, string> = {
  balanced: '首屏简洁，天气与工作台保持可见。推荐日常使用。',
  minimal: '突出时间、搜索和快捷入口，隐藏辅助模块。',
  dashboard: '信息密度更高，适合希望一屏看到更多内容。',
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

async function changeProvider(value: SearchProvider) {
  provider.value = value
  if (user.value) await persistSettings({ search_provider: value })
  else localStorage.setItem('alaxee-search-provider:guest', value)
}

function onProviderChange(event: Event) {
  const target = event.target
  if (target instanceof HTMLSelectElement && ['google', 'bing', 'baidu', 'duckduckgo'].includes(target.value)) {
    void changeProvider(target.value as SearchProvider)
  }
}

async function loadPersonalSettings() {
  if (!isLoggedIn.value || !user.value) {
    bookmarks.value = []
    homeTodos.value = []
    homeNotes.value = []
    return
  }
  const currentUserId = user.value.id
  bookmarks.value = []
  homeTodos.value = []
  homeNotes.value = []
  workspacePreferences.value = createWorkspacePreferences()
  const [bookmarkResult, settingsResult, todoResult, noteResult] = await Promise.all([
    supabase.from('bookmarks').select('id,title,url,icon,category').eq('user_id', currentUserId).order('sort_order'),
    supabase.from('user_settings').select('search_provider,weather_city,layout').eq('user_id', currentUserId).maybeSingle(),
    supabase.from('todos').select('id,title,is_completed,priority,due_at').eq('user_id', currentUserId).order('created_at', { ascending: false }).limit(50),
    supabase.from('notes').select('id,title,content,is_pinned,updated_at').eq('user_id', currentUserId).order('is_pinned', { ascending: false }).order('updated_at', { ascending: false }).limit(20),
  ])
  if (user.value?.id !== currentUserId) return
  if (!bookmarkResult.error && bookmarkResult.data) bookmarks.value = bookmarkResult.data as Bookmark[]
  if (!todoResult.error && todoResult.data) homeTodos.value = todoResult.data as FocusTodo[]
  if (!noteResult.error && noteResult.data) homeNotes.value = noteResult.data as HomeNote[]
  if (!settingsResult.error && settingsResult.data) {
    layoutMetadata.value = readLayoutMetadata(settingsResult.data.layout)
    workspacePreferences.value = readWorkspacePreferences(settingsResult.data.layout)
    provider.value = settingsResult.data.search_provider || provider.value
    layoutProfiles.value = normalizeLayoutSettings(settingsResult.data.layout)
    layout.value = cloneLayout(layoutProfiles.value.layouts[layoutProfiles.value.activeTemplate])
    if (settingsResult.data.weather_city) {
      weatherCity.value = settingsResult.data.weather_city
      await loadWeather(settingsResult.data.weather_city, false)
    }
  } else if (!settingsResult.error) {
    layoutMetadata.value = {}
    workspacePreferences.value = createWorkspacePreferences()
    layoutProfiles.value = createLayoutSettings()
    layout.value = cloneLayout(layoutProfiles.value.layouts.balanced)
  }
}

async function refreshWorkspaceContent() {
  const currentUserId = user.value?.id
  if (!currentUserId || !isLoggedIn.value) return
  const [bookmarkResult, todoResult, noteResult] = await Promise.all([
    supabase.from('bookmarks').select('id,title,url,icon,category').eq('user_id', currentUserId).order('sort_order'),
    supabase.from('todos').select('id,title,is_completed,priority,due_at').eq('user_id', currentUserId).order('created_at', { ascending: false }).limit(50),
    supabase.from('notes').select('id,title,content,is_pinned,updated_at').eq('user_id', currentUserId).order('is_pinned', { ascending: false }).order('updated_at', { ascending: false }).limit(20),
  ])
  if (user.value?.id !== currentUserId) return
  if (!bookmarkResult.error && bookmarkResult.data) bookmarks.value = bookmarkResult.data as Bookmark[]
  if (!todoResult.error && todoResult.data) homeTodos.value = todoResult.data as FocusTodo[]
  if (!noteResult.error && noteResult.data) homeNotes.value = noteResult.data as HomeNote[]
}

function handleWorkspaceDataUpdated() {
  void refreshWorkspaceContent()
}

async function persistSettings(patch: { search_provider?: SearchProvider; weather_city?: string; layout?: Json }) {
  if (!user.value) return false
  const currentUserId = user.value.id
  const { data, error } = await supabase.from('user_settings')
    .update(patch)
    .eq('user_id', currentUserId)
    .select('user_id')
    .maybeSingle()
  if (error) {
    console.warn('Could not sync preference:', error.message)
    return false
  }
  if (!data?.user_id || user.value?.id !== currentUserId) {
    console.warn('Could not sync preference: no settings row was updated for the current user.')
    return false
  }
  return true
}

async function loadWeather(city: string, persist = true) {
  const cleanCity = city.trim()
  if (!cleanCity) return
  const requestId = ++weatherRequestSequence
  weatherBusy.value = true
  weatherError.value = ''
  try {
    const geoResponse = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&language=zh&format=json`, { cache: 'no-store' })
    if (!geoResponse.ok) throw new Error('城市查询服务暂时不可用。')
    const geo = await geoResponse.json() as { results?: Array<{ name: string; latitude: number; longitude: number; country?: string; admin1?: string }> }
    if (requestId !== weatherRequestSequence) return
    const place = geo.results?.[0]
    if (!place) throw new Error('没有找到这个城市，请尝试更具体的名称。')
    const forecastResponse = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&forecast_days=5&timezone=auto`, { cache: 'no-store' })
    if (!forecastResponse.ok) throw new Error('天气服务暂时不可用。')
    const data: unknown = await forecastResponse.json()
    if (requestId !== weatherRequestSequence) return
    const displayCity = [place.name, place.admin1, place.country].filter(Boolean).join(' · ')
    weather.value = parseWeatherPayload(data, displayCity)
    weatherCity.value = cleanCity
    if (persist) {
      if (user.value) await persistSettings({ weather_city: cleanCity })
      else localStorage.setItem('alaxee-weather-city:guest', cleanCity)
    }
    if (requestId === weatherRequestSequence) weatherInput.value = ''
  } catch (err) {
    if (requestId === weatherRequestSequence) {
      weatherError.value = err instanceof Error ? err.message : '天气查询失败。'
    }
  } finally {
    if (requestId === weatherRequestSequence) weatherBusy.value = false
  }
}

function refreshWeather() {
  const city = weatherCity.value || weatherInput.value
  if (city.trim()) void loadWeather(city, false)
}

function weatherText(code: number) {
  return getWeatherDescription(code)
}

function openLayoutEditor() {
  draftLayoutProfiles.value = normalizeLayoutSettings(layoutProfiles.value)
  draftLayout.value = cloneLayout(draftLayoutProfiles.value.layouts[draftLayoutProfiles.value.activeTemplate])
  layoutMessage.value = ''
  layoutError.value = ''
  editorOpen.value = true
}

function applyTemplate(template: LayoutTemplate) {
  if (template === draftLayout.value.template) return
  const savedCurrent = saveLayoutProfile(draftLayoutProfiles.value, draftLayout.value)
  const switched = switchLayoutTemplate(savedCurrent, template)
  draftLayoutProfiles.value = switched
  draftLayout.value = cloneLayout(switched.layouts[template])
}

function toggleWidget(widget: DashboardWidget) {
  widget.visible = !widget.visible
}

function updateWidgetSpan(widget: DashboardWidget, event: Event) {
  const value = Number((event.target as HTMLSelectElement).value)
  if ([4, 6, 8, 12].includes(value)) widget.span = value as WidgetSpan
}

function moveDraftWidget(index: number, offset: number) {
  draftLayout.value = moveWidget(draftLayout.value, index, index + offset)
}

function handleDragStart(id: WidgetId, event: DragEvent) {
  draggedWidgetId.value = id
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', id)
  }
}

function handleDrop(targetId: WidgetId, event: DragEvent) {
  event.preventDefault()
  const sourceId = draggedWidgetId.value || event.dataTransfer?.getData('text/plain') as WidgetId | undefined
  if (!sourceId || sourceId === targetId) return
  const from = draftLayout.value.widgets.findIndex((item) => item.id === sourceId)
  const to = draftLayout.value.widgets.findIndex((item) => item.id === targetId)
  draftLayout.value = moveWidget(draftLayout.value, from, to)
  draggedWidgetId.value = null
}

function readLayoutMetadata(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {}
  const knownKeys = new Set(['version', 'activeTemplate', 'layouts', 'workspace', 'template', 'density', 'widgets'])
  return Object.fromEntries(Object.entries(input as Record<string, unknown>).filter(([key]) => !knownKeys.has(key)))
}

function serializeLayoutSettings(value: DashboardLayoutSettings): Json {
  // 保留视觉主题、壁纸以及未来新增的布局元数据，避免保存布局时意外清空其他偏好。
  return JSON.parse(JSON.stringify({ ...value, ...layoutMetadata.value, workspace: workspacePreferences.value })) as Json
}

function trackBookmarkVisit(bookmarkId: string) {
  window.dispatchEvent(new CustomEvent('alaxee:bookmark-visited', { detail: { id: bookmarkId } }))
}

function handleBookmarkVisited(event: Event) {
  const detail = (event as CustomEvent<{ id?: string }>).detail
  if (detail?.id) {
    workspacePreferences.value = recordRecentBookmark(workspacePreferences.value, detail.id)
    if (!user.value) localStorage.setItem(WORKSPACE_PREFERENCES_GUEST_KEY, JSON.stringify(workspacePreferences.value))
  }
}

async function saveLayout() {
  savingLayout.value = true
  layoutError.value = ''
  layoutMessage.value = ''
  const next = normalizeLayout(draftLayout.value)
  const nextProfiles = saveLayoutProfile(draftLayoutProfiles.value, next)
  try {
    if (user.value) {
      const saved = await persistSettings({ layout: serializeLayoutSettings(nextProfiles) })
      if (!saved) throw new Error('云端没有确认保存成功。请重新登录后再试；本次修改尚未应用。')
    } else {
      localStorage.setItem('alaxee-layout:guest', JSON.stringify(serializeLayoutSettings(nextProfiles)))
    }
    layoutProfiles.value = nextProfiles
    layout.value = cloneLayout(nextProfiles.layouts[nextProfiles.activeTemplate])
    editorOpen.value = false
    layoutMessage.value = '主页布局已保存。'
  } catch (err) {
    layoutError.value = err instanceof Error ? err.message : '保存布局失败。'
  } finally {
    savingLayout.value = false
  }
}

function onOpenLayoutEditorEvent() {
  openLayoutEditor()
}

function resetLayout() {
  const balanced = createLayout('balanced')
  const selected = switchLayoutTemplate(draftLayoutProfiles.value, 'balanced')
  draftLayoutProfiles.value = saveLayoutProfile(selected, balanced)
  draftLayout.value = cloneLayout(balanced)
}

async function initializeHome() {
  if (isLoggedIn.value) {
    await loadPersonalSettings()
  } else {
    bookmarks.value = []
    homeTodos.value = []
    homeNotes.value = []
    const savedProvider = localStorage.getItem('alaxee-search-provider:guest')
    provider.value = savedProvider && ['google', 'bing', 'baidu', 'duckduckgo'].includes(savedProvider)
      ? savedProvider as SearchProvider
      : 'google'
    weatherCity.value = localStorage.getItem('alaxee-weather-city:guest') || ''
    const savedLayout = localStorage.getItem('alaxee-layout:guest')
    const savedWorkspacePreferences = localStorage.getItem(WORKSPACE_PREFERENCES_GUEST_KEY)
    let parsedSavedLayout: unknown = null
    try { parsedSavedLayout = savedLayout ? JSON.parse(savedLayout) : null } catch { localStorage.removeItem('alaxee-layout:guest') }
    layoutMetadata.value = readLayoutMetadata(parsedSavedLayout)
    workspacePreferences.value = readWorkspacePreferences(parsedSavedLayout)
    if (savedWorkspacePreferences) {
      try { workspacePreferences.value = normalizeWorkspacePreferences(JSON.parse(savedWorkspacePreferences)) } catch { localStorage.removeItem(WORKSPACE_PREFERENCES_GUEST_KEY) }
    }
    try {
      layoutProfiles.value = normalizeLayoutSettings(parsedSavedLayout)
      layout.value = cloneLayout(layoutProfiles.value.layouts[layoutProfiles.value.activeTemplate])
    } catch {
      layoutProfiles.value = createLayoutSettings()
      layout.value = cloneLayout(layoutProfiles.value.layouts.balanced)
      localStorage.removeItem('alaxee-layout:guest')
    }
    if (weatherCity.value) await loadWeather(weatherCity.value, false)
  }
}

watch(() => user.value?.id, () => { void initializeHome() })
onMounted(async () => {
  window.addEventListener('alaxee:open-layout-editor', onOpenLayoutEditorEvent)
  window.addEventListener('alaxee:bookmark-visited', handleBookmarkVisited)
  window.addEventListener('alaxee:workspace-data-updated', handleWorkspaceDataUpdated)
  clockTimer = window.setInterval(() => { now.value = new Date() }, 1000)
  await initializeHome()
})
onUnmounted(() => {
  weatherRequestSequence += 1
  if (clockTimer) window.clearInterval(clockTimer)
  window.removeEventListener('alaxee:open-layout-editor', onOpenLayoutEditorEvent)
  window.removeEventListener('alaxee:bookmark-visited', handleBookmarkVisited)
  window.removeEventListener('alaxee:workspace-data-updated', handleWorkspaceDataUpdated)
})
</script>

<template>
  <section class="home-view" :class="[`density-${layout.density}`]">
    <div class="home-toolbar">
      <div class="home-context"><span class="pulse-dot"></span><span>YOUR PERSONAL DIGITAL SPACE</span></div>
      <button class="customize-button" type="button" @click="openLayoutEditor"><SlidersHorizontal :size="15" /> 自定义主页</button>
    </div>

    <div class="home-layout-grid">
      <section
        v-for="widget in visibleWidgets"
        :key="widget.id"
        class="home-widget"
        :class="[`widget-${widget.id}`, { 'widget-wide': widget.span === 12 }]"
        :style="{ gridColumn: `span ${widget.span}` }"
      >
        <template v-if="widget.id === 'hero'">
          <div class="hero-row hero-card glass-panel">
            <div class="hero-copy">
              <div class="eyebrow"><span class="pulse-dot"></span> ALAXEE START</div>
              <h1 class="clock-display">{{ timeLabel }}</h1>
              <p class="date-line">{{ dateLabel }}</p>
              <h2 class="greeting">{{ isLoggedIn ? `欢迎回来，${user?.user_metadata?.display_name || user?.email?.split('@')[0] || '朋友'}` : '欢迎来到 Alaxee Start' }}</h2>
              <p class="greeting-sub">{{ isLoggedIn ? '你的空间已经准备好了。' : greeting }}</p>
            </div>
            <div class="hero-aside">
              <span class="hero-aside-label">TODAY</span>
              <Sparkles :size="21" />
              <span>{{ isLoggedIn ? 'Make it yours.' : 'Your space, your way.' }}</span>
            </div>
          </div>
        </template>

        <template v-else-if="widget.id === 'weather'">
          <div class="weather-card glass-panel">
            <div class="weather-heading">
              <div class="section-kicker"><CloudSun :size="16" /> WEATHER</div>
              <button class="weather-refresh" type="button" aria-label="刷新天气" title="刷新天气" :disabled="weatherBusy || !weatherCity" @click="refreshWeather"><RefreshCw :size="14" :class="{ spinning: weatherBusy }" /></button>
            </div>
            <template v-if="weather">
              <div class="weather-current-row">
                <span class="weather-current-emoji" aria-hidden="true">{{ getWeatherEmoji(weather.code) }}</span>
                <div class="weather-current-copy">
                  <div class="weather-main"><strong>{{ Math.round(weather.temperature) }}°</strong><span>{{ weatherText(weather.code) }}</span></div>
                  <div class="weather-high-low"><span v-if="weather.todayHigh !== null">高 {{ Math.round(weather.todayHigh) }}°</span><span v-if="weather.todayLow !== null">低 {{ Math.round(weather.todayLow) }}°</span><span v-if="weather.precipitation !== null">降水 {{ weather.precipitation }}%</span></div>
                </div>
              </div>
              <p class="weather-city"><span>{{ weather.city }}</span><small>更新于 {{ weather.updatedAt }}</small></p>
              <div class="weather-meta"><span>体感 {{ Math.round(weather.apparent) }}°</span><span>湿度 {{ weather.humidity }}%</span><span>风速 {{ Math.round(weather.wind) }} km/h</span></div>
              <div class="weather-sun-times"><span>日出 {{ weather.sunrise }}</span><span>日落 {{ weather.sunset }}</span></div>
              <div v-if="weather.forecast.length" class="weather-forecast" aria-label="未来天气预报">
                <div v-for="day in weather.forecast" :key="day.date" class="weather-forecast-day" :class="{ today: day.isToday }">
                  <span>{{ day.isToday ? '今天' : day.label }}</span><span class="forecast-emoji">{{ day.emoji }}</span><strong>{{ day.high === null ? '—' : `${Math.round(day.high)}°` }}</strong><small>{{ day.low === null ? '—' : `${Math.round(day.low)}°` }}</small>
                </div>
              </div>
            </template>
            <template v-else><p class="weather-empty">输入城市，查看当地实时天气与未来预报。</p></template>
            <form class="weather-search" @submit.prevent="loadWeather(weatherInput)">
              <input v-model="weatherInput" aria-label="天气城市" placeholder="输入城市，例如 Shanghai" />
              <button type="submit" :disabled="weatherBusy">{{ weatherBusy ? '查询中' : '查询' }}</button>
            </form>
            <p v-if="weatherError" class="inline-error">{{ weatherError }}</p>
          </div>
        </template>

        <template v-else-if="widget.id === 'search'">
          <form class="search-panel glass-panel" @submit.prevent="submitSearch">
            <Search :size="21" class="search-icon" />
            <input v-model="query" placeholder="搜索网页，或直接输入网址…" aria-label="搜索网页或输入网址" />
            <select :value="provider" aria-label="搜索引擎" @change="onProviderChange">
              <option value="google">Google</option><option value="bing">Bing</option><option value="baidu">百度</option><option value="duckduckgo">DuckDuckGo</option>
            </select>
            <button type="submit" class="search-submit" aria-label="搜索"><ArrowUpRight :size="20" /></button>
          </form>
        </template>

        <template v-else-if="widget.id === 'bookmarks'">
          <section class="shortcut-section glass-panel shortcut-widget">
            <div class="section-heading">
              <div><span class="eyebrow">QUICK ACCESS</span><h3>快捷入口</h3></div>
              <RouterLink v-if="isLoggedIn" to="/workspace" class="subtle-link">管理入口 <ArrowUpRight :size="14" /></RouterLink>
              <RouterLink v-else to="/login" class="subtle-link">登录以保存个人入口 <ArrowUpRight :size="14" /></RouterLink>
            </div>
            <div v-if="displayedBookmarks.length" class="shortcut-grid">
              <a v-for="item in displayedBookmarks" :key="item.id" class="shortcut-card glass-panel" :href="item.url" target="_blank" rel="noopener noreferrer" @click="trackBookmarkVisit(item.id)">
                <span class="shortcut-icon">{{ item.icon || '↗' }}</span><span class="shortcut-title">{{ item.title }}</span><span v-if="isLoggedIn && isFavoriteBookmark(item.id)" class="shortcut-favorite-mark" aria-label="已收藏">★</span><small v-else-if="isLoggedIn && isRecentBookmark(item.id)" class="shortcut-recent-mark">最近</small><ArrowUpRight :size="14" class="shortcut-arrow" />
              </a>
            </div>
            <p v-if="isLoggedIn" class="shortcut-footnote">{{ favoriteCount ? `${favoriteCount} 个收藏优先显示` : '在工作台点击星标，可将常用入口固定在前面' }} · 点击入口自动记录最近访问</p>
            <p v-else class="empty-state">你的快捷入口还是空的，去工作台添加常用网站吧。</p>
          </section>
        </template>

        <template v-else-if="widget.id === 'workspace'">
          <section class="workspace-teaser glass-panel workspace-focus-card">
            <div class="workspace-focus-head">
              <div><span class="eyebrow">YOUR WORKSPACE</span><h3>{{ isLoggedIn ? '今天的重点' : '创建自己的空间' }}</h3><p>{{ isLoggedIn ? `${homeTodos.filter((todo) => !todo.is_completed).length} 项待处理 · ${pinnedNotes.length} 条置顶笔记` : '登录后同步你的书签、待办和私人笔记。' }}</p></div>
              <RouterLink :to="isLoggedIn ? '/workspace' : '/register'" class="primary-button compact">{{ isLoggedIn ? '打开工作台' : '创建账户' }} <ArrowUpRight :size="15" /></RouterLink>
            </div>
            <template v-if="isLoggedIn">
              <div class="workspace-focus-columns">
                <section class="workspace-focus-list"><strong>优先待办</strong>
                  <RouterLink v-for="todo in focusTodos" :key="todo.id" :to="{ path: '/workspace', query: { action: 'open-todo', item: todo.id } }" class="workspace-focus-item"><span class="focus-priority" :class="`priority-${todo.priority}`"></span><span>{{ todo.title }}</span><small>{{ formatDueDate(todo.due_at) }}</small></RouterLink>
                  <p v-if="!focusTodos.length" class="workspace-focus-empty">目前没有未完成任务。</p>
                </section>
                <section class="workspace-focus-list"><strong>置顶笔记</strong>
                  <RouterLink v-for="note in pinnedNotes" :key="note.id" :to="{ path: '/workspace', query: { action: 'open-note', item: note.id } }" class="workspace-focus-item note-focus-item"><span>📌</span><span>{{ note.title || '随手记' }}</span><small>打开</small></RouterLink>
                  <p v-if="!pinnedNotes.length" class="workspace-focus-empty">在工作台置顶重要笔记。</p>
                </section>
              </div>
            </template>
          </section>
        </template>
      </section>
    </div>

    <p v-if="layoutMessage" class="form-success home-feedback">{{ layoutMessage }}</p>

    <div v-if="editorOpen" class="layout-editor-backdrop" @click.self="editorOpen = false">
      <section class="layout-editor glass-panel" role="dialog" aria-modal="true" aria-labelledby="layout-editor-title">
        <header class="editor-header">
          <div><span class="eyebrow">PERSONALIZE YOUR START</span><h2 id="layout-editor-title">自定义主页</h2><p>每个模板都会单独记住布局；调整完成后点击保存布局。</p></div>
          <button class="icon-button" type="button" aria-label="关闭编辑器" @click="editorOpen = false"><X :size="17" /></button>
        </header>

        <div class="template-grid">
          <button v-for="template in templateOptions" :key="template" type="button" class="template-card" :class="{ active: draftLayout.template === template }" @click="applyTemplate(template)">
            <span class="template-preview" :class="`preview-${template}`"><i></i><i></i><i></i><i></i></span>
            <strong>{{ template === 'balanced' ? '融合平衡' : template === 'minimal' ? '极简模式' : '信息仪表盘' }}</strong>
            <small>{{ templateDescriptions[template] }}</small>
          </button>
        </div>

        <div class="editor-section-heading"><div><strong>模块管理</strong><small>拖动排序，也可以使用上下箭头调整顺序。</small></div><span class="count-pill">{{ draftVisibleWidgets.length }} 个显示</span></div>
        <div class="widget-editor-list">
          <div
            v-for="(widget, index) in draftLayout.widgets"
            :key="widget.id"
            class="widget-editor-row"
            :class="{ dragging: draggedWidgetId === widget.id, hidden: !widget.visible }"
            draggable="true"
            @dragstart="handleDragStart(widget.id, $event)"
            @dragover.prevent
            @drop="handleDrop(widget.id, $event)"
            @dragend="draggedWidgetId = null"
          >
            <span class="drag-handle" :aria-label="`拖动${widgetLabels[widget.id]}`"><GripVertical :size="17" /></span>
            <div class="widget-editor-name"><strong>{{ widgetLabels[widget.id] }}</strong><small>{{ widget.visible ? '显示在首页' : '已隐藏' }}</small></div>
            <select :value="widget.span" aria-label="模块宽度" :disabled="!widget.visible" @change="updateWidgetSpan(widget, $event)">
              <option :value="12">整行</option><option :value="8">宽</option><option :value="6">半宽</option><option :value="4">窄</option>
            </select>
            <button class="quiet-icon" type="button" :disabled="index === 0" aria-label="上移" @click="moveDraftWidget(index, -1)"><ChevronUp :size="16" /></button>
            <button class="quiet-icon" type="button" :disabled="index === draftLayout.widgets.length - 1" aria-label="下移" @click="moveDraftWidget(index, 1)"><ChevronDown :size="16" /></button>
            <button class="visibility-button" type="button" :aria-label="widget.visible ? '隐藏模块' : '显示模块'" @click="toggleWidget(widget)"><Eye v-if="widget.visible" :size="16" /><EyeOff v-else :size="16" /></button>
          </div>
        </div>

        <div class="editor-options">
          <label>布局密度
            <select v-model="draftLayout.density"><option value="comfortable">舒适</option><option value="compact">紧凑</option></select>
          </label>
          <button class="text-button" type="button" @click="resetLayout"><ArrowDown :size="14" /> 恢复融合平衡模板</button>
        </div>
        <p v-if="layoutError" class="form-error">{{ layoutError }}</p>
        <footer class="editor-actions">
          <button class="secondary-button" type="button" @click="editorOpen = false">取消</button>
          <button class="primary-button" type="button" :disabled="savingLayout || !draftVisibleWidgets.length" @click="saveLayout"><Check :size="16" /> {{ savingLayout ? '保存中…' : '保存布局' }}</button>
        </footer>
      </section>
    </div>
  </section>
</template>
