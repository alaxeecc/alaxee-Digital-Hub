<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowUpRight, Check, ChevronDown, ChevronUp, Circle, ExternalLink,
  FileText, GripVertical, Pencil, Plus, Search, SlidersHorizontal, Trash2, X,
} from '@lucide/vue'
import { supabase } from '../lib/supabase'
import { useDialogFocus } from '../lib/dialog-focus'
import { updateUserSettings } from '../lib/user-settings'
import { useAuth } from '../stores/auth'
import { createWorkspacePreferences, pruneWorkspacePreferences, readWorkspacePreferences, recordRecentBookmark, toggleFavoriteBookmark, writeWorkspacePreferences, type WorkspacePreferences } from '../lib/workspace-preferences'
import {
  fetchCloudflareAnalytics,
  type CloudflareAnalyticsResult,
} from '../lib/cloudflare-analytics.mjs'
import {
  cloneWorkspaceDashboardLayout, createWorkspaceDashboardLayout, moveWorkspaceDashboardWidget,
  normalizeWorkspaceDashboardLayout, readWorkspaceDashboard, writeWorkspaceDashboard,
  type WorkspaceDashboardLayout, type WorkspaceDashboardWidgetId,
} from '../lib/workspace-dashboard'
import BookmarkJsonImport from '../components/BookmarkJsonImport.vue'

type Bookmark = {
  id: string
  title: string
  url: string
  icon: string
  category: string
  is_public: boolean
  sort_order: number
}
type Todo = { id: string; title: string; is_completed: boolean; priority: string; due_at: string | null }
type Note = { id: string; title: string; content: string; is_pinned: boolean; updated_at: string }
type BookmarkForm = { title: string; url: string; icon: string; category: string; is_public: boolean }

const { user } = useAuth()
const route = useRoute()
const router = useRouter()
const bookmarks = ref<Bookmark[]>([])
const todos = ref<Todo[]>([])
const notes = ref<Note[]>([])
const bookmarksLoading = ref(true)
const todosLoading = ref(true)
const notesLoading = ref(true)
let workspaceLoadSequence = 0
let workspaceDataUserId: string | null = null
const workspacePreferences = ref<WorkspacePreferences>(createWorkspacePreferences())
const workspaceDashboard = ref<WorkspaceDashboardLayout>(createWorkspaceDashboardLayout())
const dashboardDraft = ref<WorkspaceDashboardLayout>(createWorkspaceDashboardLayout())
const dashboardEditorOpen = ref(false)
const savingDashboard = ref(false)
const cloudflareAnalytics = ref<CloudflareAnalyticsResult>({
  state: 'unknown',
  message: '尚未启用 Cloudflare 数据读取。',
})
const cloudflareBusy = ref(false)
let cloudflareRequestSequence = 0
type OverviewWidgetContent = {
  title: string
  value?: number
  detail?: string
  progress?: number
  kind?: 'cloudflare-analytics'
}
const overviewWidgetLabels: Record<WorkspaceDashboardWidgetId, string> = {
  bookmarks: '快捷入口',
  'pending-todos': '待处理',
  'completed-todos': '已完成',
  notes: '最近笔记',
  'cloudflare-analytics': 'Cloudflare Workers',
}
const overviewWidgetContent = computed<Record<WorkspaceDashboardWidgetId, OverviewWidgetContent>>(() => ({
  bookmarks: { title: '快捷入口', value: bookmarks.value.length, detail: '已保存的网站' },
  'pending-todos': { title: '待处理', value: pendingTodoCount.value, detail: '近 30 项中未完成的任务' },
  'completed-todos': { title: '已完成', value: completedTodoCount.value, detail: `近 30 项完成率 ${todoCompletionRate.value}%`, progress: todoCompletionRate.value },
  notes: { title: '最近笔记', value: notes.value.length, detail: '最近保存的 10 篇记录' },
  'cloudflare-analytics': { title: 'Cloudflare Workers', detail: '过去 24 小时 · 流量与运行分析', kind: 'cloudflare-analytics' },
}))
const visibleOverviewWidgets = computed(() => workspaceDashboard.value.widgets.flatMap((widget) => {
  const content = overviewWidgetContent.value[widget.id as WorkspaceDashboardWidgetId]
  return widget.visible && content ? [{ ...widget, ...content }] : []
}))
const dashboardEditorWidgets = computed(() => dashboardDraft.value.widgets.filter(
  (widget) => Object.prototype.hasOwnProperty.call(overviewWidgetLabels, widget.id),
))
const todoPriority = ref<'low' | 'normal' | 'high'>('normal')
const todoDueAt = ref('')
const busy = ref(true)
const savingBookmark = ref(false)
const error = ref('')
const success = ref('')
const bookmarkSearch = ref('')
const activeCategory = ref('全部')
const editorOpen = ref(false)
const bookmarkEditorDialog = ref<HTMLElement | null>(null)
const editingId = ref<string | null>(null)
const draggedBookmarkId = ref<string | null>(null)
const orderingBookmarks = ref(false)
const bookmarkForm = ref<BookmarkForm>(emptyBookmarkForm())
const todoTitle = ref('')
const noteTitle = ref('')
const noteContent = ref('')
const todoInputEl = ref<HTMLInputElement | null>(null)
const noteContentEl = ref<HTMLTextAreaElement | null>(null)
const completedTodoCount = computed(() => todos.value.filter((todo) => todo.is_completed).length)
const pendingTodoCount = computed(() => todos.value.length - completedTodoCount.value)
const todoCompletionRate = computed(() => todos.value.length ? Math.round((completedTodoCount.value / todos.value.length) * 100) : 0)
const favoriteBookmarks = computed(() => bookmarks.value.filter((item) => workspacePreferences.value.favoriteBookmarkIds.includes(item.id)))

function emptyBookmarkForm(): BookmarkForm {
  return { title: '', url: '', icon: '↗', category: '常用', is_public: false }
}

const categories = computed(() => ['全部', ...new Set(bookmarks.value.map((item) => item.category.trim() || '未分类'))])
const filteredBookmarks = computed(() => {
  const query = bookmarkSearch.value.trim().toLocaleLowerCase()
  return bookmarks.value.filter((item) => {
    const matchesCategory = activeCategory.value === '全部' || (item.category.trim() || '未分类') === activeCategory.value
    const matchesQuery = !query || `${item.title} ${item.url} ${item.category}`.toLocaleLowerCase().includes(query)
    return matchesCategory && matchesQuery
  })
})

async function loadWorkspace() {
  if (!user.value) return
  const currentUserId = user.value.id
  const requestSequence = ++workspaceLoadSequence
  const isCurrentRequest = () => user.value?.id === currentUserId && requestSequence === workspaceLoadSequence

  if (workspaceDataUserId !== currentUserId) {
    workspaceDataUserId = currentUserId
    bookmarks.value = []
    todos.value = []
    notes.value = []
    workspacePreferences.value = createWorkspacePreferences()
    workspaceDashboard.value = createWorkspaceDashboardLayout()
    dashboardDraft.value = createWorkspaceDashboardLayout()
    dashboardEditorOpen.value = false
    activeCategory.value = '全部'
  }

  busy.value = true
  error.value = ''
  bookmarksLoading.value = true
  todosLoading.value = true
  notesLoading.value = true

  const bookmarkPromise = (async () => {
    try {
      const result = await supabase.from('bookmarks')
        .select('id,title,url,icon,category,is_public,sort_order')
        .eq('user_id', currentUserId).order('sort_order').order('created_at')
      if (isCurrentRequest()) {
        if (result.error) error.value = result.error.message
        else bookmarks.value = (result.data || []) as Bookmark[]
        bookmarksLoading.value = false
      }
      return result
    } catch (cause) {
      if (isCurrentRequest()) {
        error.value = cause instanceof Error ? cause.message : '读取网站收藏失败。'
        bookmarksLoading.value = false
      }
      return null
    }
  })()

  const todoPromise = (async () => {
    try {
      const result = await supabase.from('todos')
        .select('id,title,is_completed,priority,due_at')
        .eq('user_id', currentUserId).order('created_at', { ascending: false }).limit(30)
      if (isCurrentRequest()) {
        if (result.error) error.value = result.error.message
        else todos.value = (result.data || []) as Todo[]
        todosLoading.value = false
      }
      return result
    } catch (cause) {
      if (isCurrentRequest()) {
        error.value = cause instanceof Error ? cause.message : '读取待办事项失败。'
        todosLoading.value = false
      }
      return null
    }
  })()

  const notePromise = (async () => {
    try {
      const result = await supabase.from('notes')
        .select('id,title,content,is_pinned,updated_at')
        .eq('user_id', currentUserId).order('is_pinned', { ascending: false }).order('updated_at', { ascending: false }).limit(10)
      if (isCurrentRequest()) {
        if (result.error) error.value = result.error.message
        else notes.value = (result.data || []) as Note[]
        notesLoading.value = false
      }
      return result
    } catch (cause) {
      if (isCurrentRequest()) {
        error.value = cause instanceof Error ? cause.message : '读取笔记失败。'
        notesLoading.value = false
      }
      return null
    }
  })()

  const settingsPromise = (async () => {
    try {
      return await supabase.from('user_settings')
        .select('layout').eq('user_id', currentUserId).maybeSingle()
    } catch (cause) {
      if (isCurrentRequest()) error.value = cause instanceof Error ? cause.message : '读取工作台设置失败。'
      return null
    }
  })()

  const [bookmarkResult, todoResult, noteResult, settingsResult] = await Promise.all([
    bookmarkPromise,
    todoPromise,
    notePromise,
    settingsPromise,
  ])
  if (!isCurrentRequest()) return

  const firstError = bookmarkResult?.error || todoResult?.error || noteResult?.error || settingsResult?.error
  if (firstError) error.value = firstError.message
  workspacePreferences.value = pruneWorkspacePreferences(
    readWorkspacePreferences(settingsResult?.data?.layout),
    bookmarks.value.map((item) => item.id),
  )
  workspaceDashboard.value = readWorkspaceDashboard(settingsResult?.data?.layout)
  if (!categories.value.includes(activeCategory.value)) activeCategory.value = '全部'
  busy.value = false
}

function isFavorite(bookmarkId: string) {
  return workspacePreferences.value.favoriteBookmarkIds.includes(bookmarkId)
}

async function saveWorkspacePreferences(next: WorkspacePreferences) {
  if (!user.value) return false
  const currentUserId = user.value.id
  await updateUserSettings(currentUserId, (layout) => {
    if (user.value?.id !== currentUserId) throw new Error('登录账号发生变化，已停止保存。')
    return writeWorkspacePreferences(layout, next)
  })
  if (user.value?.id !== currentUserId) throw new Error('登录账号发生变化，已停止保存。')
  return true
}

function getOverviewWidgetTitle(widgetId: string) {
  return overviewWidgetLabels[widgetId as WorkspaceDashboardWidgetId] || widgetId
}

async function refreshCloudflareMetrics() {
  const currentUserId = user.value?.id
  if (!currentUserId || cloudflareBusy.value) return
  const requestSequence = ++cloudflareRequestSequence
  cloudflareBusy.value = true

  try {
    const { data, error: sessionError } = await supabase.auth.getSession()
    if (sessionError || !data.session?.access_token) {
      cloudflareAnalytics.value = { state: 'error', message: '登录状态已失效，请重新登录。' }
      return
    }
    if (user.value?.id !== currentUserId || requestSequence !== cloudflareRequestSequence) return
    cloudflareAnalytics.value = await fetchCloudflareAnalytics(data.session.access_token)
  } catch {
    cloudflareAnalytics.value = { state: 'error', message: '无法读取 Cloudflare 指标。' }
  } finally {
    if (requestSequence === cloudflareRequestSequence) cloudflareBusy.value = false
  }
}

function formatCloudflareNumber(value: number) {
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 }).format(value)
}

function formatCloudflareCpu(value: number | null) {
  return value === null ? '—' : `${new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)} ms`
}

function formatCloudflareUpdatedAt(value: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).format(new Date(value))
}

function openDashboardEditor() {
  dashboardDraft.value = cloneWorkspaceDashboardLayout(workspaceDashboard.value)
  dashboardEditorOpen.value = true
}

function cancelDashboardEditor() {
  if (savingDashboard.value) return
  dashboardEditorOpen.value = false
}

function moveDashboardDraftWidget(widgetId: string, offset: -1 | 1) {
  dashboardDraft.value = moveWorkspaceDashboardWidget(dashboardDraft.value, widgetId, offset)
}

async function saveDashboardLayout() {
  if (!user.value || savingDashboard.value) return
  savingDashboard.value = true
  error.value = ''
  try {
    const currentUserId = user.value.id
    await updateUserSettings(currentUserId, (layout) => {
      if (user.value?.id !== currentUserId) throw new Error('登录账号发生变化，已停止保存。')
      return writeWorkspaceDashboard(layout, dashboardDraft.value)
    })
    if (user.value?.id !== currentUserId) {
      throw new Error('登录账号发生变化，已停止保存。')
    }

    workspaceDashboard.value = normalizeWorkspaceDashboardLayout(dashboardDraft.value)
    dashboardEditorOpen.value = false
    success.value = '工作台概览布局已保存。'
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存工作台概览布局失败。'
  } finally {
    savingDashboard.value = false
  }
}

async function toggleFavorite(item: Bookmark) {
  const next = toggleFavoriteBookmark(workspacePreferences.value, item.id)
  try {
    await saveWorkspacePreferences(next)
    workspacePreferences.value = next
    success.value = next.favoriteBookmarkIds.includes(item.id) ? `已收藏「${item.title}」。` : `已取消收藏「${item.title}」。`
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存收藏状态失败。'
  }
}

function trackBookmarkVisit(bookmarkId: string) {
  window.dispatchEvent(new CustomEvent('alaxee:bookmark-visited', { detail: { id: bookmarkId } }))
}

function handleBookmarkVisited(event: Event) {
  const detail = (event as CustomEvent<{ id?: string }>).detail
  if (detail?.id) workspacePreferences.value = recordRecentBookmark(workspacePreferences.value, detail.id)
}

function handleWorkspaceDataUpdated() {
  void loadWorkspace()
}

function openAddBookmark() {
  editingId.value = null
  bookmarkForm.value = emptyBookmarkForm()
  error.value = ''
  editorOpen.value = true
}

function openEditBookmark(item: Bookmark) {
  editingId.value = item.id
  bookmarkForm.value = {
    title: item.title,
    url: item.url,
    icon: item.icon || '↗',
    category: item.category || '常用',
    is_public: item.is_public,
  }
  error.value = ''
  editorOpen.value = true
}

function closeBookmarkEditor() {
  if (savingBookmark.value) return
  editorOpen.value = false
}

useDialogFocus(editorOpen, bookmarkEditorDialog, closeBookmarkEditor)

function normalizedUrl(value: string) {
  let candidate = value.trim()
  if (!candidate) throw new Error('请填写网站网址。')
  if (!/^https?:\/\//i.test(candidate)) candidate = `https://${candidate}`
  let parsed: URL
  try { parsed = new URL(candidate) } catch { throw new Error('网址格式不正确，请检查后重试。') }
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('只支持 HTTP 或 HTTPS 网站地址。')
  return parsed.toString()
}

async function saveBookmark() {
  if (!user.value) return
  const title = bookmarkForm.value.title.trim()
  const category = bookmarkForm.value.category.trim() || '未分类'
  const icon = bookmarkForm.value.icon.trim() || '↗'
  if (!title) { error.value = '请填写入口名称。'; return }
  if (title.length > 80) { error.value = '入口名称不能超过 80 个字符。'; return }
  if (category.length > 40) { error.value = '分类名称不能超过 40 个字符。'; return }
  if (icon.length > 32) { error.value = '图标内容不能超过 32 个字符。'; return }
  let url = ''
  try { url = normalizedUrl(bookmarkForm.value.url) } catch (err) {
    error.value = err instanceof Error ? err.message : '网址格式不正确。'
    return
  }
  savingBookmark.value = true
  error.value = ''
  try {
    const payload = { title, url, icon, category, is_public: bookmarkForm.value.is_public }
    const result = editingId.value
      ? await supabase.from('bookmarks').update(payload).eq('id', editingId.value).eq('user_id', user.value.id)
      : await supabase.from('bookmarks').insert({ ...payload, sort_order: bookmarks.value.length })
    if (result.error) throw result.error
    editorOpen.value = false
    success.value = editingId.value ? '快捷入口已更新。' : '快捷入口已添加。'
    await loadWorkspace()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存快捷入口失败。'
  } finally {
    savingBookmark.value = false
  }
}

async function deleteBookmark(item: Bookmark) {
  if (!window.confirm(`确定删除「${item.title}」吗？此操作无法撤销。`)) return
  const { error: deleteError } = await supabase.from('bookmarks').delete().eq('id', item.id).eq('user_id', user.value?.id || '')
  if (deleteError) error.value = deleteError.message
  else {
    const remaining = bookmarks.value.filter((entry) => entry.id !== item.id)
    if (remaining.length) await persistBookmarkOrder(remaining)
    const cleanedPreferences = pruneWorkspacePreferences(workspacePreferences.value, remaining.map((entry) => entry.id))
    try { await saveWorkspacePreferences(cleanedPreferences); workspacePreferences.value = cleanedPreferences } catch (err) { error.value = err instanceof Error ? err.message : '清理收藏记录失败。' }
    success.value = '快捷入口已删除。'
    await loadWorkspace()
  }
}

async function persistBookmarkOrder(next: Bookmark[]) {
  if (!user.value || orderingBookmarks.value) return
  orderingBookmarks.value = true
  const previous = bookmarks.value
  bookmarks.value = next.map((item, index) => ({ ...item, sort_order: index }))
  try {
    const results = await Promise.all(bookmarks.value.map((item) =>
      supabase.from('bookmarks').update({ sort_order: item.sort_order }).eq('id', item.id).eq('user_id', user.value!.id),
    ))
    const failed = results.find((result) => result.error)
    if (failed?.error) {
      bookmarks.value = previous
      error.value = `排序保存失败：${failed.error.message}`
      return
    }
    success.value = '入口顺序已保存。'
  } finally {
    orderingBookmarks.value = false
  }
}

function moveBookmark(item: Bookmark, offset: number) {
  const from = bookmarks.value.findIndex((entry) => entry.id === item.id)
  const to = from + offset
  if (from < 0 || to < 0 || to >= bookmarks.value.length) return
  const next = [...bookmarks.value]
  const [moving] = next.splice(from, 1)
  next.splice(to, 0, moving)
  void persistBookmarkOrder(next)
}

function onBookmarkDragStart(item: Bookmark, event: DragEvent) {
  if (activeCategory.value !== '全部' || bookmarkSearch.value.trim()) {
    event.preventDefault()
    return
  }
  draggedBookmarkId.value = item.id
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', item.id)
  }
}

function onBookmarkDrop(target: Bookmark, event: DragEvent) {
  event.preventDefault()
  const sourceId = draggedBookmarkId.value || event.dataTransfer?.getData('text/plain')
  draggedBookmarkId.value = null
  if (!sourceId || sourceId === target.id || activeCategory.value !== '全部' || bookmarkSearch.value.trim()) return
  const from = bookmarks.value.findIndex((entry) => entry.id === sourceId)
  const to = bookmarks.value.findIndex((entry) => entry.id === target.id)
  if (from < 0 || to < 0) return
  const next = [...bookmarks.value]
  const [moving] = next.splice(from, 1)
  next.splice(to, 0, moving)
  void persistBookmarkOrder(next)
}

async function addTodo() {
  if (!user.value || !todoTitle.value.trim()) return
  const dueAt = todoDueAt.value ? new Date(todoDueAt.value).toISOString() : null
  const { error: insertError } = await supabase.from('todos').insert({ title: todoTitle.value.trim(), priority: todoPriority.value, due_at: dueAt })
  if (insertError) error.value = insertError.message
  else { todoTitle.value = ''; todoPriority.value = 'normal'; todoDueAt.value = ''; await loadWorkspace() }
}

async function toggleTodo(todo: Todo) {
  const { error: updateError } = await supabase.from('todos').update({ is_completed: !todo.is_completed }).eq('id', todo.id).eq('user_id', user.value?.id || '')
  if (updateError) error.value = updateError.message
  else await loadWorkspace()
}

async function updateTodoPriority(todo: Todo, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (value !== 'low' && value !== 'normal' && value !== 'high') return
  const { error: updateError } = await supabase.from('todos').update({ priority: value }).eq('id', todo.id).eq('user_id', user.value?.id || '')
  if (updateError) error.value = updateError.message
  else await loadWorkspace()
}

async function deleteTodo(id: string) {
  const { error: deleteError } = await supabase.from('todos').delete().eq('id', id).eq('user_id', user.value?.id || '')
  if (deleteError) error.value = deleteError.message
  else await loadWorkspace()
}

async function addNote() {
  if (!user.value || !noteContent.value.trim()) return
  const { error: insertError } = await supabase.from('notes').insert({ title: noteTitle.value.trim() || '随手记', content: noteContent.value.trim() })
  if (insertError) error.value = insertError.message
  else { noteTitle.value = ''; noteContent.value = ''; await loadWorkspace() }
}

async function toggleNotePinned(note: Note) {
  const { error: updateError } = await supabase.from('notes').update({ is_pinned: !note.is_pinned }).eq('id', note.id).eq('user_id', user.value?.id || '')
  if (updateError) error.value = updateError.message
  else { success.value = note.is_pinned ? '笔记已取消置顶。' : '笔记已置顶到主页。'; await loadWorkspace() }
}

async function deleteNote(id: string) {
  const { error: deleteError } = await supabase.from('notes').delete().eq('id', id).eq('user_id', user.value?.id || '')
  if (deleteError) error.value = deleteError.message
  else await loadWorkspace()
}

async function handleRouteAction() {
  const action = typeof route.query.action === 'string' ? route.query.action : ''
  if (!action) return
  await nextTick()
  if (action === 'add-bookmark') {
    openAddBookmark()
  } else if (action === 'add-todo' || action === 'focus-todo') {
    todoInputEl.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    todoInputEl.value?.focus()
  } else if (action === 'add-note' || action === 'focus-note') {
    noteContentEl.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    noteContentEl.value?.focus()
  } else if (action === 'open-todo' || action === 'open-note') {
    if (busy.value) await loadWorkspace()
    await nextTick()
    const recordId = typeof route.query.item === 'string' ? route.query.item : ''
    const target = recordId ? document.getElementById(`workspace-${action === 'open-todo' ? 'todo' : 'note'}-${recordId}`) : null
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      target.classList.add('command-target-highlight')
      window.setTimeout(() => target.classList.remove('command-target-highlight'), 1800)
    } else if (action === 'open-todo') {
      todoInputEl.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    } else {
      noteContentEl.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }
  await router.replace({ path: '/workspace' })
}

onMounted(() => {
  window.addEventListener('alaxee:bookmark-visited', handleBookmarkVisited)
  window.addEventListener('alaxee:workspace-data-updated', handleWorkspaceDataUpdated)

  const initialLoad = loadWorkspace()
  const action = typeof route.query.action === 'string' ? route.query.action : ''
  if (action === 'open-todo' || action === 'open-note') {
    // Record deep links need the loaded collection before scrolling to the target.
    void initialLoad.then(() => handleRouteAction())
  } else if (action) {
    // Add/focus actions can run while independent collections finish loading.
    void handleRouteAction()
  }
})
onUnmounted(() => {
  workspaceLoadSequence += 1
  window.removeEventListener('alaxee:bookmark-visited', handleBookmarkVisited)
  window.removeEventListener('alaxee:workspace-data-updated', handleWorkspaceDataUpdated)
})
watch(
  () => visibleOverviewWidgets.value.some((widget) => widget.id === 'cloudflare-analytics'),
  (visible) => {
    if (visible) void refreshCloudflareMetrics()
    else {
      cloudflareRequestSequence += 1
      cloudflareBusy.value = false
    }
  },
)
watch(() => route.query.action, () => { void handleRouteAction() })
</script>

<template>
  <section class="workspace-view workspace-view-spatial">
    <div class="page-heading workspace-page-heading"><div><span class="eyebrow">私人空间</span><h1>我的工作台</h1><p>常用网站放在前面，待办与笔记集中在下面。</p></div><div class="user-avatar workspace-avatar">{{ (user?.email?.[0] || 'A').toUpperCase() }}</div></div>
    <p v-if="error" class="form-error workspace-feedback">{{ error }}</p>
    <p v-if="success" class="form-success workspace-feedback">{{ success }}</p>
    <div class="workspace-environment">
    <section v-if="!busy" class="workspace-overview-section" aria-label="工作台概览区域">
      <div class="workspace-overview-heading workspace-section-heading">
        <div><span class="eyebrow">AT A GLANCE</span><h2>空间概览</h2></div>
        <button class="secondary-button compact" type="button" @click="openDashboardEditor">
          <SlidersHorizontal :size="14" /> 自定义概览
        </button>
      </div>
      <div v-if="visibleOverviewWidgets.length" class="workspace-overview workspace-metric-rail" aria-label="工作台概览">
        <article
          v-for="widget in visibleOverviewWidgets"
          :key="widget.id"
          class="workspace-stat workspace-metric"
          :class="`workspace-stat-${widget.id}`"
          :style="{ gridColumn: `span ${widget.span}` }"
        >
          <template v-if="widget.kind === 'cloudflare-analytics'">
            <div class="workspace-cloudflare-header">
              <span>{{ widget.title }}</span>
              <span class="workspace-cloudflare-state" :class="`is-${cloudflareAnalytics.state}`">
                {{ cloudflareAnalytics.state === 'fresh' ? '已更新' : cloudflareAnalytics.state === 'unknown' ? '未配置' : '暂不可用' }}
              </span>
            </div>
            <template v-if="cloudflareAnalytics.state === 'fresh'">
              <div class="workspace-cloudflare-metrics">
                <div><small>请求数</small><strong>{{ formatCloudflareNumber(cloudflareAnalytics.metrics.requests) }}</strong></div>
                <div><small>错误数</small><strong>{{ formatCloudflareNumber(cloudflareAnalytics.metrics.errors) }}</strong></div>
                <div><small>子请求</small><strong>{{ formatCloudflareNumber(cloudflareAnalytics.metrics.subrequests) }}</strong></div>
                <div><small>CPU P50 / P99</small><strong>{{ formatCloudflareCpu(cloudflareAnalytics.metrics.cpuP50Ms) }} / {{ formatCloudflareCpu(cloudflareAnalytics.metrics.cpuP99Ms) }}</strong></div>
              </div>
              <div class="workspace-cloudflare-meta">
                <small>过去 24 小时 · Cloudflare GraphQL Analytics</small>
                <time>更新于 {{ formatCloudflareUpdatedAt(cloudflareAnalytics.updatedAt) }}</time>
              </div>
              <small class="workspace-cloudflare-disclaimer">流量分析数据，不等同账单计量。</small>
            </template>
            <div v-else class="workspace-cloudflare-message" role="status">
              <p>{{ cloudflareAnalytics.message }}</p>
              <small>配置完成后，这里会显示真实的 Workers 运行指标。</small>
            </div>
            <div class="workspace-cloudflare-actions">
              <button class="secondary-button compact" type="button" :disabled="cloudflareBusy" @click="refreshCloudflareMetrics">
                {{ cloudflareBusy ? '读取中…' : '刷新数据' }}
              </button>
            </div>
          </template>
          <template v-else>
            <span>{{ widget.title }}</span>
            <strong>{{ widget.value }}</strong>
            <small>{{ widget.detail }}</small>
            <div v-if="widget.id === 'completed-todos'" class="workspace-progress">
              <i :style="{ width: `${widget.progress || 0}%` }"></i>
            </div>
          </template>
        </article>
      </div>
      <p v-else class="empty-state workspace-overview-empty">概览卡片已全部隐藏。打开“自定义概览”重新启用。</p>
    </section>

    <div class="workspace-grid workspace-content-grid">
      <section class="content-card glass-panel bookmarks-panel workspace-surface workspace-library" aria-labelledby="workspace-bookmarks-title">
        <div class="card-heading bookmark-manager-heading"><div><span class="eyebrow">YOUR SITES</span><h2 id="workspace-bookmarks-title">我的常用网站</h2><p class="small-muted">保存每天使用的网站，按分类整理，也可以导入浏览器书签。</p></div><span class="count-pill">{{ bookmarks.length }} 个网站 · {{ favoriteBookmarks.length }} 个星标</span></div>
        <div class="bookmark-toolbar">
          <label class="bookmark-search"><Search :size="15" /><input v-model="bookmarkSearch" placeholder="搜索名称、网址或分类…" aria-label="搜索快捷入口" /></label>
          <div class="bookmark-toolbar-actions"><BookmarkJsonImport :existing-bookmarks="bookmarks" @imported="loadWorkspace" /><button class="primary-button compact" type="button" @click="openAddBookmark"><Plus :size="15" /> 添加网站</button></div>
        </div>
        <div v-if="categories.length > 1" class="category-filter" aria-label="按分类筛选">
          <button v-for="category in categories" :key="category" type="button" :class="{ active: activeCategory === category }" @click="activeCategory = category">{{ category }}</button>
        </div>
        <div v-if="filteredBookmarks.length" class="managed-list bookmark-managed-list">
          <div v-for="item in filteredBookmarks" :key="item.id" class="managed-item bookmark-managed-item" :class="{ dragging: draggedBookmarkId === item.id }" @dragover.prevent @drop="onBookmarkDrop(item, $event)">
            <span class="drag-handle" title="拖动排序" draggable="true" @dragstart="onBookmarkDragStart(item, $event)" @dragend="draggedBookmarkId = null"><GripVertical :size="15" /></span>
            <span class="list-icon bookmark-list-icon">{{ item.icon || '↗' }}</span>
            <div class="managed-main"><strong>{{ item.title }}</strong><a :href="item.url" target="_blank" rel="noopener noreferrer" @click="trackBookmarkVisit(item.id)">{{ item.url }} <ExternalLink :size="11" /></a><small class="bookmark-category-label">{{ item.category || '未分类' }}</small></div>
            <span class="visibility-tag" :class="item.is_public ? 'public' : 'private'">{{ item.is_public ? '公开' : '私人' }}</span>
            <div class="bookmark-row-actions">
              <button class="quiet-icon favorite-toggle" type="button" :class="{ active: isFavorite(item.id) }" :aria-label="isFavorite(item.id) ? '取消收藏' : '收藏入口'" :title="isFavorite(item.id) ? '取消收藏' : '收藏入口'" @click="toggleFavorite(item)">{{ isFavorite(item.id) ? '★' : '☆' }}</button>
              <button class="quiet-icon" type="button" :disabled="activeCategory !== '全部' || !!bookmarkSearch.trim() || bookmarks.findIndex(x => x.id === item.id) === 0" aria-label="上移入口" title="上移" @click="moveBookmark(item, -1)"><ChevronUp :size="14" /></button>
              <button class="quiet-icon" type="button" :disabled="activeCategory !== '全部' || !!bookmarkSearch.trim() || bookmarks.findIndex(x => x.id === item.id) === bookmarks.length - 1" aria-label="下移入口" title="下移" @click="moveBookmark(item, 1)"><ChevronDown :size="14" /></button>
              <button class="quiet-icon" type="button" aria-label="编辑入口" title="编辑" @click="openEditBookmark(item)"><Pencil :size="14" /></button>
              <button class="quiet-icon danger-icon" type="button" aria-label="删除入口" title="删除" @click="deleteBookmark(item)"><Trash2 :size="14" /></button>
            </div>
          </div>
        </div>
        <p v-else-if="bookmarksLoading" class="muted-line" role="status">正在读取网站收藏…</p>
        <p v-else class="empty-state">{{ bookmarks.length ? '没有匹配的快捷入口。' : '还没有保存的网站。先添加每天最常用的几个入口。' }}</p>
        <p v-if="activeCategory === '全部' && !bookmarkSearch.trim() && bookmarks.length > 1" class="bookmark-sort-hint">拖动左侧把手，或使用星标和上下箭头整理常用网站。</p>
      </section>

      <section class="content-card glass-panel todo-panel workspace-surface workspace-tasks">
        <div class="card-heading"><div><span class="eyebrow">TODAY</span><h2>待办事项</h2></div><span class="count-pill">{{ pendingTodoCount }} 未完成</span></div>
        <form class="inline-add todo-add-form" @submit.prevent="addTodo"><input ref="todoInputEl" v-model="todoTitle" placeholder="添加一项任务…" aria-label="新的待办" required /><select v-model="todoPriority" aria-label="任务优先级"><option value="high">高</option><option value="normal">普通</option><option value="low">低</option></select><input v-model="todoDueAt" type="datetime-local" aria-label="截止时间（可选）" title="截止时间（可选）" /><button class="square-add" type="submit" aria-label="添加任务"><Plus :size="18" /></button></form>
        <div v-if="todos.length" class="managed-list"><div v-for="todo in todos" :id="`workspace-todo-${todo.id}`" :key="todo.id" class="managed-item todo-row"><button class="todo-toggle" :aria-label="todo.is_completed ? '标记未完成' : '标记完成'" @click="toggleTodo(todo)"><Check v-if="todo.is_completed" :size="15" /><Circle v-else :size="15" /></button><span class="todo-title" :class="{ completed: todo.is_completed }">{{ todo.title }}<small class="todo-meta">{{ todo.priority === 'high' ? '高优先级' : todo.priority === 'low' ? '低优先级' : '普通' }} · {{ todo.due_at ? new Date(todo.due_at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '未设期限' }}</small></span><select class="todo-priority-select" :value="todo.priority" aria-label="更改任务优先级" @change="updateTodoPriority(todo, $event)"><option value="high">高</option><option value="normal">普通</option><option value="low">低</option></select><button class="quiet-icon" @click="deleteTodo(todo.id)" aria-label="删除任务"><Trash2 :size="15" /></button></div></div>
        <p v-else-if="todosLoading" class="muted-line" role="status">正在读取待办事项…</p>
        <p v-else class="empty-state">今天还没有任务。先从一件小事开始。</p>
      </section>

      <section class="content-card glass-panel notes-panel workspace-surface workspace-notes">
        <div class="card-heading"><div><span class="eyebrow">PRIVATE NOTES</span><h2>快速笔记</h2></div><FileText :size="19" class="muted-icon" /></div>
        <form class="note-compose" @submit.prevent="addNote"><input v-model="noteTitle" placeholder="笔记标题（可选）" aria-label="笔记标题" /><textarea ref="noteContentEl" v-model="noteContent" placeholder="记录一个想法、链接或待处理事项…" aria-label="笔记内容" rows="3" required></textarea><button class="primary-button compact" type="submit">保存笔记 <ArrowUpRight :size="15" /></button></form>
        <div v-if="notes.length" class="notes-list"><article v-for="note in notes" :id="`workspace-note-${note.id}`" :key="note.id" class="note-item"><div class="note-item-head"><strong>{{ note.is_pinned ? '📌 ' : '' }}{{ note.title }}</strong><div class="note-actions"><button class="quiet-icon note-pin-toggle" :class="{ active: note.is_pinned }" @click="toggleNotePinned(note)" :aria-label="note.is_pinned ? '取消置顶笔记' : '置顶笔记'" :title="note.is_pinned ? '取消置顶' : '置顶到主页'">{{ note.is_pinned ? '★' : '☆' }}</button><button class="quiet-icon" @click="deleteNote(note.id)" aria-label="删除笔记"><Trash2 :size="14" /></button></div></div><p>{{ note.content }}</p><time>{{ new Date(note.updated_at).toLocaleString() }}</time></article></div>
        <p v-else-if="notesLoading" class="muted-line" role="status">正在读取笔记…</p>
        <p v-else class="empty-state">保存的笔记只属于当前账户。</p>
      </section>

      <section class="content-card glass-panel account-panel workspace-account-strip"><span class="eyebrow">YOUR SPACE</span><h2>个人空间设置</h2><p>管理主页主题、天气城市、公开资料和快捷入口权限。</p><RouterLink to="/settings" class="primary-button compact">打开设置 <ArrowUpRight :size="15" /></RouterLink></section>
    </div>
    </div>


    <section v-if="dashboardEditorOpen" class="workspace-dashboard-editor content-card glass-panel" aria-label="自定义工作台概览">
      <header class="workspace-dashboard-editor-heading">
        <div><span class="eyebrow">PERSONALIZE</span><h2>自定义概览</h2><p>选择要显示的统计卡片，调整顺序与桌面宽度。</p></div>
        <button class="quiet-icon" type="button" aria-label="关闭概览编辑" :disabled="savingDashboard" @click="cancelDashboardEditor"><X :size="16" /></button>
      </header>
      <div class="workspace-dashboard-options">
        <div v-for="(widget, index) in dashboardEditorWidgets" :key="widget.id" class="workspace-dashboard-option">
          <label class="workspace-dashboard-option-label">
            <input v-model="widget.visible" type="checkbox" />
            <span><strong>{{ getOverviewWidgetTitle(widget.id) }}</strong><small>{{ widget.visible ? '显示在概览中' : '当前已隐藏' }}</small></span>
          </label>
          <select v-model.number="widget.span" :aria-label="`${getOverviewWidgetTitle(widget.id)}卡片宽度`">
            <option :value="3">标准宽度</option>
            <option :value="6">半行宽度</option>
            <option :value="12">整行宽度</option>
          </select>
          <button class="quiet-icon" type="button" :aria-label="`上移概览卡片：${getOverviewWidgetTitle(widget.id)}`" :disabled="index === 0 || savingDashboard" @click="moveDashboardDraftWidget(widget.id, -1)"><ChevronUp :size="15" /></button>
          <button class="quiet-icon" type="button" :aria-label="`下移概览卡片：${getOverviewWidgetTitle(widget.id)}`" :disabled="index === dashboardEditorWidgets.length - 1 || savingDashboard" @click="moveDashboardDraftWidget(widget.id, 1)"><ChevronDown :size="15" /></button>
        </div>
      </div>
      <footer class="workspace-dashboard-editor-actions">
        <button class="secondary-button compact" type="button" :disabled="savingDashboard" @click="cancelDashboardEditor">取消</button>
        <button class="primary-button compact" type="button" :disabled="savingDashboard" @click="saveDashboardLayout">
          <Check :size="15" /> {{ savingDashboard ? '保存中…' : '保存布局' }}
        </button>
      </footer>
    </section>
    <div v-if="editorOpen" class="layout-editor-backdrop" @click.self="closeBookmarkEditor">
      <section ref="bookmarkEditorDialog" class="bookmark-editor glass-panel" role="dialog" aria-modal="true" aria-labelledby="bookmark-editor-title" tabindex="-1">
        <header class="editor-header"><div><span class="eyebrow">QUICK ACCESS</span><h2 id="bookmark-editor-title">{{ editingId ? '编辑快捷入口' : '添加快捷入口' }}</h2><p>分类用于筛选网站；是否显示在公开主页，由“允许显示在公开主页”控制。</p></div><button class="icon-button" type="button" aria-label="关闭" @click="closeBookmarkEditor"><X :size="17" /></button></header>
        <form class="bookmark-form" @submit.prevent="saveBookmark">
          <label class="field-label">入口名称<input v-model="bookmarkForm.title" class="text-input" maxlength="80" placeholder="例如：GitHub" required /></label>
          <label class="field-label">网站网址<input v-model="bookmarkForm.url" class="text-input" type="text" inputmode="url" placeholder="https://github.com" required /></label>
          <div class="bookmark-form-pair"><label class="field-label">图标 / Emoji<input v-model="bookmarkForm.icon" class="text-input" maxlength="32" placeholder="↗ 或 🐙" /></label><label class="field-label">分类<input v-model="bookmarkForm.category" class="text-input" maxlength="40" list="bookmark-category-options" placeholder="例如：开发工具" /><datalist id="bookmark-category-options"><option v-for="category in categories.filter(x => x !== '全部')" :key="category" :value="category" /></datalist></label></div>
          <label class="bookmark-public-toggle"><input v-model="bookmarkForm.is_public" type="checkbox" /><span><strong>允许显示在公开主页</strong><small>只有启用公开主页时，这个入口才会对访客显示。</small></span></label>
          <p v-if="error" class="form-error">{{ error }}</p>
          <footer class="editor-actions"><button class="secondary-button" type="button" @click="closeBookmarkEditor">取消</button><button class="primary-button" type="submit" :disabled="savingBookmark"><Check :size="16" /> {{ savingBookmark ? '保存中…' : '保存入口' }}</button></footer>
        </form>
      </section>
    </div>
  </section>
</template>
