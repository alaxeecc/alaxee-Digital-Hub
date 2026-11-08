<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  ArrowDown, Check, ChevronDown, ChevronUp,
  Eye, EyeOff, GripVertical, SlidersHorizontal, X,
} from '@lucide/vue'
import { supabase } from '../lib/supabase'
import { useDialogFocus } from '../lib/dialog-focus'
import { invalidateUserSettings, loadUserSettings } from '../lib/user-settings'
import { useAuth } from '../stores/auth'
import WidgetHost from '../components/widgets/WidgetHost.vue'
import { getDashboardWidgetDefinition, isDashboardWidgetRegistered } from '../core/modules/registry'
import type { WidgetComponentProps } from '../core/modules/contract'
import type { Json, SearchProvider } from '../lib/database.types'
import { parseWeatherPayload, type WeatherSnapshot } from '../lib/weather-utils.mjs'
import {
  cloneLayout, createLayout, createLayoutSettings, moveWidget, normalizeLayout, normalizeLayoutSettings,
  saveLayoutProfile, switchLayoutTemplate, widgetLabels,
  type DashboardLayout, type DashboardLayoutSettings, type DashboardWidget, type LayoutTemplate, type WidgetId, type WidgetSpan,
} from '../lib/layout'
import {
  createWorkspacePreferences, normalizeWorkspacePreferences, readWorkspacePreferences, recordRecentBookmark, rankBookmarks, selectFocusTodos,
  WORKSPACE_PREFERENCES_GUEST_KEY, type FocusTodo, type WorkspacePreferences,
} from '../lib/workspace-preferences'

type Bookmark = { id: string; title: string; url: string; icon: string; category: string; is_public: boolean }
type PersonalServiceLink = {
  id: string
  title: string
  domain: string
  url: string
  mark: string
  status: string
  statusTone: 'pending' | 'reserved' | 'external'
}
type HomeNote = { id: string; title: string; content: string; is_pinned: boolean; updated_at: string }

const { user, isLoggedIn } = useAuth()
const provider = ref<SearchProvider>('google')
const welcomeName = computed(() => user.value?.user_metadata?.display_name || user.value?.email?.split('@')[0] || '朋友')
const pendingTodoCount = computed(() => homeTodos.value.filter((todo) => !todo.is_completed).length)
const bookmarks = ref<Bookmark[]>([])
const homeTodos = ref<FocusTodo[]>([])
const homeNotes = ref<HomeNote[]>([])
const bookmarksLoading = ref(false)
const todosLoading = ref(false)
const notesLoading = ref(false)
const homeSettingsLoading = ref(true)
let homeRequestSequence = 0
let initializedHomeUserKey = ''
let initializingHomeUserKey = ''
let bookmarksRequestSequence = 0
let todosRequestSequence = 0
let notesRequestSequence = 0
const workspacePreferences = ref<WorkspacePreferences>(createWorkspacePreferences())
const weatherCity = ref('')
const weatherInput = ref('')
const weather = ref<WeatherSnapshot | null>(null)
const weatherBusy = ref(false)
const weatherError = ref('')
let weatherRequestSequence = 0
const editorOpen = ref(false)
const layoutEditorDialog = ref<HTMLElement | null>(null)
const savingLayout = ref(false)
const layoutMessage = ref('')
const layoutError = ref('')
const layout = ref<DashboardLayout>(createLayout())
const draftLayout = ref<DashboardLayout>(createLayout())
const layoutProfiles = ref<DashboardLayoutSettings>(createLayoutSettings())
const layoutMetadata = ref<Record<string, unknown>>({})
const draftLayoutProfiles = ref<DashboardLayoutSettings>(createLayoutSettings())
const draggedWidgetId = ref<WidgetId | null>(null)
const homeViewRef = ref<HTMLElement | null>(null)
const homeFitLevel = ref(0)
let homeFitObserver: ResizeObserver | null = null
let homeFitMutationObserver: MutationObserver | null = null
let homeFitFrame: number | null = null
let homeFitChecking = false
let homeFitCheckRequested = false
let homeFitDisposed = false

const compactHomeSpans: Partial<Record<WidgetId, WidgetSpan>> = {
  hero: 7,
  weather: 5,
  search: 12,
  bookmarks: 8,
  workspace: 4,
}

function getHomeWidgetSpan(widget: DashboardWidget): WidgetSpan {
  return homeFitLevel.value > 0
    ? compactHomeSpans[widget.id] ?? widget.span
    : widget.span
}

function finishHomeFitCheck() {
  homeFitChecking = false
  if (homeFitCheckRequested) {
    homeFitCheckRequested = false
    if (!homeFitDisposed && window.innerWidth > 900) scheduleHomeFitCheck()
  }
}

function measureHomeFit() {
  const homeElement = homeViewRef.value
  if (
    homeFitDisposed
    || !homeElement
    || window.innerWidth <= 900
    || homeFitLevel.value >= 2
    || homeElement.scrollHeight <= homeElement.clientHeight + 1
  ) {
    finishHomeFitCheck()
    return
  }

  homeFitLevel.value += 1
  void nextTick(() => {
    if (homeFitDisposed) return
    homeFitFrame = window.requestAnimationFrame(() => {
      homeFitFrame = null
      measureHomeFit()
    })
  })
}

function scheduleHomeFitCheck() {
  if (homeFitDisposed || window.innerWidth <= 900) return
  if (homeFitChecking || homeFitFrame !== null) {
    homeFitCheckRequested = true
    return
  }

  homeFitCheckRequested = false
  homeFitFrame = window.requestAnimationFrame(() => {
    homeFitFrame = null
    homeFitChecking = true
    measureHomeFit()
  })
}

function handleHomeViewportResize() {
  homeFitLevel.value = 0
  scheduleHomeFitCheck()
}

function observeHomeFit() {
  const homeElement = homeViewRef.value
  if (!homeElement) return

  const homeFitTargetSelector = '.home-layout-grid, .home-widget, .personal-service-card, .shortcut-card'
  const observedTargets = new WeakSet<Element>()

  const observeHomeFitTree = (node: Node) => {
    if (!(node instanceof Element) || !homeFitObserver) return

    if (node.matches(homeFitTargetSelector) && !observedTargets.has(node)) {
      homeFitObserver.observe(node)
      observedTargets.add(node)
    }

    node.querySelectorAll<HTMLElement>(homeFitTargetSelector).forEach((target) => {
      if (observedTargets.has(target)) return
      homeFitObserver?.observe(target)
      observedTargets.add(target)
    })
  }

  const unobserveHomeFitTree = (node: Node) => {
    if (!(node instanceof Element) || !homeFitObserver) return

    if (observedTargets.has(node)) {
      homeFitObserver.unobserve(node)
      observedTargets.delete(node)
    }

    node.querySelectorAll<HTMLElement>(homeFitTargetSelector).forEach((target) => {
      if (!observedTargets.has(target)) return
      homeFitObserver?.unobserve(target)
      observedTargets.delete(target)
    })
  }

  if (typeof ResizeObserver !== 'undefined') {
    homeFitObserver = new ResizeObserver(scheduleHomeFitCheck)
    homeFitObserver.observe(homeElement)
    observeHomeFitTree(homeElement)
  }

  homeFitMutationObserver = new MutationObserver((records) => {
    // Only inserted/removed subtrees can add or remove resize targets.
    // Character-data changes still request an overflow check, but do not rescan Home.
    for (const record of records) {
      record.addedNodes.forEach(observeHomeFitTree)
      record.removedNodes.forEach(unobserveHomeFitTree)
    }
    scheduleHomeFitCheck()
  })
  homeFitMutationObserver.observe(homeElement, {
    childList: true,
    characterData: true,
    subtree: true,
  })
  scheduleHomeFitCheck()
}

useDialogFocus(editorOpen, layoutEditorDialog, () => {
  editorOpen.value = false
})

const visibleWidgets = computed(() => layout.value.widgets.filter(
  (widget) => widget.visible && isDashboardWidgetRegistered(widget.id),
))
const draftVisibleWidgets = computed(() => draftLayout.value.widgets.filter(
  (widget) => widget.visible && isDashboardWidgetRegistered(widget.id),
))
const guestBookmarks: Bookmark[] = [
  { id: 'guest-chatgpt', title: 'ChatGPT', url: 'https://chatgpt.com', icon: '✳', category: 'AI', is_public: false },
  { id: 'guest-youtube', title: 'YouTube', url: 'https://youtube.com', icon: '▶', category: 'Media', is_public: false },
  { id: 'guest-wiki', title: 'Wikipedia', url: 'https://www.wikipedia.org', icon: '◎', category: 'Reading', is_public: false },
]
function isPrivatePersonalServiceBookmark(bookmark: Bookmark) {
  return bookmark.category.trim() === '个人服务' && bookmark.is_public === false
}
const personalServices = computed<PersonalServiceLink[]>(() => bookmarks.value
  .filter(isPrivatePersonalServiceBookmark)
  .map((bookmark) => {
    let domain = bookmark.url
    try {
      domain = new URL(bookmark.url).hostname.replace(/^www\./i, '')
    } catch {
      // Keep the saved URL visible if a legacy bookmark cannot be parsed.
    }
    return {
      id: bookmark.id,
      title: bookmark.title,
      domain,
      url: bookmark.url,
      mark: bookmark.icon.trim() || bookmark.title.trim().slice(0, 2) || '↗',
      status: '仅当前账户可见',
      statusTone: 'reserved',
    }
  }))
const displayedBookmarks = computed(() => isLoggedIn.value
  ? rankBookmarks(bookmarks.value.filter((bookmark) => !isPrivatePersonalServiceBookmark(bookmark)), workspacePreferences.value).slice(0, 8)
  : guestBookmarks)
const focusTodos = computed(() => selectFocusTodos(homeTodos.value, 3))
const pinnedNotes = computed(() => homeNotes.value.filter((note) => note.is_pinned).slice(0, 2))
const favoriteCount = computed(() => workspacePreferences.value.favoriteBookmarkIds.filter((id) => bookmarks.value.some((item) => item.id === id)).length)

const templateOptions: LayoutTemplate[] = ['balanced', 'minimal', 'dashboard']
const templateDescriptions: Record<LayoutTemplate, string> = {
  balanced: '首屏简洁，天气与工作台保持可见。推荐日常使用。',
  minimal: '突出时间、搜索和快捷入口，隐藏辅助模块。',
  dashboard: '信息密度更高，适合希望一屏看到更多内容。',
}

async function changeProvider(value: SearchProvider) {
  provider.value = value
  if (user.value) await persistSettings({ search_provider: value })
  else localStorage.setItem('alaxee-search-provider:guest', value)
}

function isCurrentHomeRequest(userId: string, sequence: number) {
  return sequence === homeRequestSequence
    && isLoggedIn.value
    && user.value?.id === userId
}

async function loadBookmarksForUser(userId: string, sequence: number, showLoading = false) {
  const requestSequence = ++bookmarksRequestSequence
  if (showLoading) bookmarksLoading.value = true
  try {
    const { data, error } = await supabase.from('bookmarks')
      .select('id,title,url,icon,category,is_public')
      .eq('user_id', userId)
      .order('sort_order')
    if (!isCurrentHomeRequest(userId, sequence) || requestSequence !== bookmarksRequestSequence) return
    if (error) throw error
    bookmarks.value = (data ?? []) as Bookmark[]
  } catch (error) {
    if (isCurrentHomeRequest(userId, sequence) && requestSequence === bookmarksRequestSequence) {
      console.warn('Could not load Home bookmarks:', error)
    }
  } finally {
    if (isCurrentHomeRequest(userId, sequence) && requestSequence === bookmarksRequestSequence) {
      bookmarksLoading.value = false
    }
  }
}

async function loadTodosForUser(userId: string, sequence: number, showLoading = false) {
  const requestSequence = ++todosRequestSequence
  if (showLoading) todosLoading.value = true
  try {
    const { data, error } = await supabase.from('todos')
      .select('id,title,is_completed,priority,due_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50)
    if (!isCurrentHomeRequest(userId, sequence) || requestSequence !== todosRequestSequence) return
    if (error) throw error
    homeTodos.value = (data ?? []) as FocusTodo[]
  } catch (error) {
    if (isCurrentHomeRequest(userId, sequence) && requestSequence === todosRequestSequence) {
      console.warn('Could not load Home todos:', error)
    }
  } finally {
    if (isCurrentHomeRequest(userId, sequence) && requestSequence === todosRequestSequence) {
      todosLoading.value = false
    }
  }
}

async function loadNotesForUser(userId: string, sequence: number, showLoading = false) {
  const requestSequence = ++notesRequestSequence
  if (showLoading) notesLoading.value = true
  try {
    const { data, error } = await supabase.from('notes')
      .select('id,title,content,is_pinned,updated_at')
      .eq('user_id', userId)
      .order('is_pinned', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(20)
    if (!isCurrentHomeRequest(userId, sequence) || requestSequence !== notesRequestSequence) return
    if (error) throw error
    homeNotes.value = (data ?? []) as HomeNote[]
  } catch (error) {
    if (isCurrentHomeRequest(userId, sequence) && requestSequence === notesRequestSequence) {
      console.warn('Could not load Home notes:', error)
    }
  } finally {
    if (isCurrentHomeRequest(userId, sequence) && requestSequence === notesRequestSequence) {
      notesLoading.value = false
    }
  }
}

function applyDefaultPersonalSettings() {
  layoutMetadata.value = {}
  workspacePreferences.value = createWorkspacePreferences()
  layoutProfiles.value = createLayoutSettings()
  layout.value = cloneLayout(layoutProfiles.value.layouts.balanced)
  provider.value = 'google'
  weatherCity.value = ''
}

async function initializeHome() {
  const currentUserId = isLoggedIn.value ? user.value?.id : undefined
  const userKey = currentUserId ? `user:${currentUserId}` : 'guest'
  if (initializedHomeUserKey === userKey || initializingHomeUserKey === userKey) return

  const sequence = ++homeRequestSequence
  initializingHomeUserKey = userKey
  initializedHomeUserKey = ''
  homeSettingsLoading.value = Boolean(currentUserId)
  bookmarks.value = []
  homeTodos.value = []
  homeNotes.value = []
  bookmarksLoading.value = Boolean(currentUserId)
  todosLoading.value = Boolean(currentUserId)
  notesLoading.value = Boolean(currentUserId)
  weatherRequestSequence += 1
  weather.value = null
  weatherCity.value = ''
  weatherBusy.value = false
  weatherError.value = ''
  applyDefaultPersonalSettings()

  if (!currentUserId) {
    const savedProvider = localStorage.getItem('alaxee-search-provider:guest')
    provider.value = savedProvider && ['google', 'bing', 'baidu', 'duckduckgo'].includes(savedProvider)
      ? savedProvider as SearchProvider
      : 'google'
    weatherCity.value = localStorage.getItem('alaxee-weather-city:guest') || ''
    const savedLayout = localStorage.getItem('alaxee-layout:guest')
    const savedWorkspacePreferences = localStorage.getItem(WORKSPACE_PREFERENCES_GUEST_KEY)
    let parsedSavedLayout: unknown = null
    try {
      parsedSavedLayout = savedLayout ? JSON.parse(savedLayout) : null
    } catch {
      localStorage.removeItem('alaxee-layout:guest')
    }
    layoutMetadata.value = readLayoutMetadata(parsedSavedLayout)
    workspacePreferences.value = readWorkspacePreferences(parsedSavedLayout)
    if (savedWorkspacePreferences) {
      try {
        workspacePreferences.value = normalizeWorkspacePreferences(JSON.parse(savedWorkspacePreferences))
      } catch {
        localStorage.removeItem(WORKSPACE_PREFERENCES_GUEST_KEY)
      }
    }
    try {
      layoutProfiles.value = normalizeLayoutSettings(parsedSavedLayout)
      layout.value = cloneLayout(layoutProfiles.value.layouts[layoutProfiles.value.activeTemplate])
    } catch {
      layoutProfiles.value = createLayoutSettings()
      layout.value = cloneLayout(layoutProfiles.value.layouts.balanced)
      localStorage.removeItem('alaxee-layout:guest')
    }
    bookmarksLoading.value = false
    todosLoading.value = false
    notesLoading.value = false
    homeSettingsLoading.value = false
    initializedHomeUserKey = userKey
    initializingHomeUserKey = ''
    if (weatherCity.value) void loadWeather(weatherCity.value, false)
    return
  }

  let settingsResult: Awaited<ReturnType<typeof loadUserSettings>> | null = null
  try {
    settingsResult = await loadUserSettings(currentUserId)
  } catch (error) {
    if (!isCurrentHomeRequest(currentUserId, sequence)) return
    console.warn('Could not load Home settings:', error)
  }
  if (!isCurrentHomeRequest(currentUserId, sequence)) return

  if (settingsResult && !settingsResult.error && settingsResult.data) {
    layoutMetadata.value = readLayoutMetadata(settingsResult.data.layout)
    workspacePreferences.value = readWorkspacePreferences(settingsResult.data.layout)
    provider.value = settingsResult.data.search_provider || 'google'
    layoutProfiles.value = normalizeLayoutSettings(settingsResult.data.layout)
    layout.value = cloneLayout(layoutProfiles.value.layouts[layoutProfiles.value.activeTemplate])
    if (settingsResult.data.weather_city) weatherCity.value = settingsResult.data.weather_city
  } else {
    applyDefaultPersonalSettings()
  }

  // The saved layout and search provider are now applied. The three content
  // collections hydrate independently and never gate one another.
  homeSettingsLoading.value = false
  initializedHomeUserKey = userKey
  initializingHomeUserKey = ''
  if (weatherCity.value) void loadWeather(weatherCity.value, false)
  void loadBookmarksForUser(currentUserId, sequence, true)
  void loadTodosForUser(currentUserId, sequence, true)
  void loadNotesForUser(currentUserId, sequence, true)
}

async function refreshWorkspaceContent() {
  const currentUserId = user.value?.id
  if (!currentUserId || !isLoggedIn.value) return
  const sequence = homeRequestSequence
  void loadBookmarksForUser(currentUserId, sequence)
  void loadTodosForUser(currentUserId, sequence)
  void loadNotesForUser(currentUserId, sequence)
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
  invalidateUserSettings(currentUserId)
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

function updateWeatherInput(value: string) {
  weatherInput.value = value
}

// Keep each widget's props in its own computed value. The Hero widget owns its
// minute-aligned clock so clock ticks never invalidate the Home page render tree.
const heroWidgetProps = computed<WidgetComponentProps>(() => ({
  isLoggedIn: isLoggedIn.value,
  displayName: String(welcomeName.value),
}))

const weatherWidgetProps = computed<WidgetComponentProps>(() => ({
  weather: weather.value,
  weatherCity: weatherCity.value,
  weatherBusy: weatherBusy.value,
  weatherError: weatherError.value,
  input: weatherInput.value,
  onRefresh: refreshWeather,
  onSearch: loadWeather,
  'onUpdate:input': updateWeatherInput,
}))

const searchWidgetProps = computed<WidgetComponentProps>(() => ({
  provider: provider.value,
  'onUpdate:provider': changeProvider,
}))

const bookmarksWidgetProps = computed<WidgetComponentProps>(() => ({
  isLoggedIn: isLoggedIn.value,
  isLoading: bookmarksLoading.value,
  services: personalServices.value,
  items: displayedBookmarks.value,
  favoriteBookmarkIds: workspacePreferences.value.favoriteBookmarkIds,
  recentBookmarkIds: workspacePreferences.value.recentBookmarks.map((item) => item.id),
  favoriteCount: favoriteCount.value,
  onVisit: trackBookmarkVisit,
}))

const workspaceWidgetProps = computed<WidgetComponentProps>(() => ({
  isLoggedIn: isLoggedIn.value,
  isTodosLoading: todosLoading.value,
  isNotesLoading: notesLoading.value,
  pendingTodoCount: pendingTodoCount.value,
  pinnedNotes: pinnedNotes.value,
  focusTodos: focusTodos.value,
}))

function getDashboardWidgetProps(widgetId: WidgetId): WidgetComponentProps {
  switch (widgetId) {
    case 'hero': return heroWidgetProps.value
    case 'weather': return weatherWidgetProps.value
    case 'search': return searchWidgetProps.value
    case 'bookmarks': return bookmarksWidgetProps.value
    case 'workspace': return workspaceWidgetProps.value
    default: return {}
  }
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
  if ([4, 5, 6, 7, 8, 12].includes(value)) widget.span = value as WidgetSpan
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
  window.addEventListener('resize', handleHomeViewportResize, { passive: true })
  await nextTick()
  observeHomeFit()
  await initializeHome()
  await nextTick()
  scheduleHomeFitCheck()
})
onUnmounted(() => {
  homeRequestSequence += 1
  weatherRequestSequence += 1
  homeFitDisposed = true
  homeFitObserver?.disconnect()
  homeFitMutationObserver?.disconnect()
  homeFitChecking = false
  homeFitCheckRequested = false
  if (homeFitFrame !== null) window.cancelAnimationFrame(homeFitFrame)
  window.removeEventListener('resize', handleHomeViewportResize)
  window.removeEventListener('alaxee:open-layout-editor', onOpenLayoutEditorEvent)
  window.removeEventListener('alaxee:bookmark-visited', handleBookmarkVisited)
  window.removeEventListener('alaxee:workspace-data-updated', handleWorkspaceDataUpdated)
})
</script>

<template>
  <section
    ref="homeViewRef"
    class="home-view"
    :class="[
      `density-${layout.density}`,
      { 'home-fit-compact': homeFitLevel > 0, 'home-fit-dense': homeFitLevel > 1 },
    ]"
    :data-home-fit-level="homeFitLevel"
  >
    <div class="home-toolbar">
      <div class="home-context"><span class="pulse-dot"></span><span>YOUR PERSONAL DIGITAL SPACE</span></div>
      <button class="customize-button" type="button" @click="openLayoutEditor"><SlidersHorizontal :size="15" /> 自定义主页</button>
    </div>

    <div v-if="homeSettingsLoading" class="home-layout-grid home-layout-loading" aria-label="正在恢复主页布局" aria-busy="true">
      <div class="home-widget" style="grid-column: span 7"><div class="home-loading-surface home-loading-hero"></div></div>
      <div class="home-widget" style="grid-column: span 5"><div class="home-loading-surface home-loading-weather"></div></div>
      <div class="home-widget" style="grid-column: span 12"><div class="home-loading-surface home-loading-search"></div></div>
      <div class="home-widget" style="grid-column: span 8"><div class="home-loading-surface home-loading-bookmarks"></div></div>
      <div class="home-widget" style="grid-column: span 4"><div class="home-loading-surface home-loading-workspace"></div></div>
    </div>
    <div v-else class="home-layout-grid">
      <section
        v-for="widget in visibleWidgets"
        :key="widget.id"
        class="home-widget"
        :class="[`widget-${widget.id}`, { 'widget-wide': widget.span === 12 }]"
        :style="{ gridColumn: `span ${getHomeWidgetSpan(widget)}` }"
      >
        <WidgetHost
          :widget="getDashboardWidgetDefinition(widget.id)"
          :instance-id="`dashboard-${widget.id}`"
          :component-props="getDashboardWidgetProps(widget.id)"
        />
      </section>
    </div>

    <p v-if="layoutMessage" class="form-success home-feedback">{{ layoutMessage }}</p>

    <div v-if="editorOpen" class="layout-editor-backdrop" @click.self="editorOpen = false">
      <section ref="layoutEditorDialog" class="layout-editor glass-panel" role="dialog" aria-modal="true" aria-labelledby="layout-editor-title" tabindex="-1">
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
            <span class="drag-handle" :aria-label="`拖动${widgetLabels[widget.id] || widget.id}`"><GripVertical :size="17" /></span>
            <div class="widget-editor-name"><strong>{{ widgetLabels[widget.id] || '暂不支持的模块' }}</strong><small>{{ isDashboardWidgetRegistered(widget.id) ? (widget.visible ? '显示在首页' : '已隐藏') : `当前版本无法加载 · ${widget.id}（配置已保留）` }}</small></div>
            <select :value="widget.span" aria-label="模块宽度" :disabled="!widget.visible" @change="updateWidgetSpan(widget, $event)">
              <option :value="12">整行</option><option :value="8">宽</option><option :value="7">略宽</option><option :value="6">半宽</option><option :value="5">略窄</option><option :value="4">窄</option>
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


<style scoped>
.home-layout-loading {
  align-items: stretch;
}
.home-loading-surface {
  min-height: 100%;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 20px;
  background:
    linear-gradient(110deg, transparent 30%, color-mix(in srgb, var(--surface-strong) 62%, transparent) 48%, transparent 66%),
    color-mix(in srgb, var(--surface) 82%, transparent);
  background-size: 220% 100%, 100% 100%;
  animation: home-loading-shimmer 1.7s ease-in-out infinite;
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}
.home-loading-hero,
.home-loading-weather {
  min-height: 188px;
}
.home-loading-search {
  min-height: 80px;
}
.home-loading-bookmarks,
.home-loading-workspace {
  min-height: 214px;
}
@keyframes home-loading-shimmer {
  to { background-position: -220% 0, 0 0; }
}
@media (max-width: 900px) {
  .home-layout-loading .home-widget {
    grid-column: span 12 !important;
  }
  .home-loading-hero,
  .home-loading-weather {
    min-height: 148px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .home-loading-surface { animation: none; }
}
</style>
