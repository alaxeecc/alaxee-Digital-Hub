<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { useAuth } from '../stores/auth'
import { useDialogFocus } from '../lib/dialog-focus'

type PaletteKind = 'command' | 'bookmark' | 'todo' | 'note'
type PaletteItem = {
  id: string
  title: string
  subtitle: string
  icon: string
  kind: PaletteKind
  keywords?: string
  url?: string
  action?: string
}

const router = useRouter()
const { user, isLoggedIn } = useAuth()
const isOpen = ref(false)
const query = ref('')
const loading = ref(false)
const activeIndex = ref(0)
const inputEl = ref<HTMLInputElement | null>(null)
const paletteDialog = ref<HTMLElement | null>(null)
const records = ref<PaletteItem[]>([])
let loadSequence = 0

const commands = computed<PaletteItem[]>(() => {
  const items: PaletteItem[] = [
    { id: 'go-home', title: '返回首页', subtitle: '打开 Alaxee Start 首页', icon: '⌂', kind: 'command', keywords: 'home start 首页', action: 'home' },
    { id: 'customize-home', title: '自定义主页布局', subtitle: '切换模板、调整模块顺序与显示方式', icon: '✧', kind: 'command', keywords: 'layout template customize 主页 布局 模板', action: 'customize-home' },
    { id: 'resource-library', title: '打开资源书签库', subtitle: '浏览 AI、开发、云平台和 API 工具', icon: '▤', kind: 'command', keywords: 'library resources bookmarks 资源 书签 工具', action: 'resource-library' },
    { id: 'open-chatgpt', title: '打开 ChatGPT', subtitle: '打开 ChatGPT；当前对话可从账号历史记录继续', icon: '✦', kind: 'command', keywords: 'chatgpt openai ai 对话', action: 'open-chatgpt' },
  ]
  if (isLoggedIn.value) {
    items.push(
      { id: 'go-workspace', title: '打开工作台', subtitle: '管理快捷入口、待办和笔记', icon: '▦', kind: 'command', keywords: 'workspace 工作台 dashboard', action: 'workspace' },
      { id: 'go-settings', title: '打开个人设置', subtitle: '主题、公开主页和个人偏好', icon: '⚙', kind: 'command', keywords: 'settings 设置 theme', action: 'settings' },
      { id: 'add-bookmark', title: '添加快捷入口', subtitle: '创建一个新网站入口', icon: '＋', kind: 'command', keywords: 'bookmark shortcut link 添加网站', action: 'add-bookmark' },
      { id: 'add-todo', title: '新建待办', subtitle: '快速记录一项需要完成的任务', icon: '☑', kind: 'command', keywords: 'todo task 待办 任务', action: 'add-todo' },
      { id: 'add-note', title: '新建笔记', subtitle: '记录灵感、内容或临时信息', icon: '✎', kind: 'command', keywords: 'note notes 笔记 记录', action: 'add-note' },
    )
  } else {
    items.push({ id: 'go-login', title: '登录以使用个人工作台', subtitle: '同步你的快捷入口、待办和私人笔记', icon: '↗', kind: 'command', keywords: 'login 登录 account', action: 'login' })
  }
  if (query.value.trim()) {
    items.unshift({
      id: 'search-web', title: `网页搜索「${query.value.trim()}」`, subtitle: '使用 Google 搜索整个互联网', icon: '⌕',
      kind: 'command', keywords: 'web internet google 网页 搜索', action: 'search-web',
    })
  }
  return items
})

const filteredItems = computed(() => {
  const term = query.value.trim().toLocaleLowerCase()
  const all = [...commands.value, ...records.value]
  if (!term) return all.slice(0, 12)
  return all.filter((item) => `${item.title} ${item.subtitle} ${item.keywords || ''}`.toLocaleLowerCase().includes(term)).slice(0, 30)
})

watch(filteredItems, () => { activeIndex.value = 0 })

async function loadRecords() {
  const sequence = ++loadSequence
  records.value = []
  loading.value = false
  if (!isLoggedIn.value || !user.value || !isSupabaseConfigured) return
  loading.value = true
  const userId = user.value.id
  try {
    const [bookmarkResult, todoResult, noteResult] = await Promise.all([
      supabase.from('bookmarks').select('id,title,url,icon,category').eq('user_id', userId).order('sort_order').limit(200),
      supabase.from('todos').select('id,title,is_completed').eq('user_id', userId).order('created_at', { ascending: false }).limit(30),
      supabase.from('notes').select('id,title,content,updated_at').eq('user_id', userId).order('updated_at', { ascending: false }).limit(10),
    ])
    if (sequence !== loadSequence || user.value?.id !== userId) return
    if (bookmarkResult.error) console.warn('Command search bookmarks:', bookmarkResult.error.message)
    if (todoResult.error) console.warn('Command search todos:', todoResult.error.message)
    if (noteResult.error) console.warn('Command search notes:', noteResult.error.message)
    records.value = [
      ...((bookmarkResult.data || []).map((item) => ({
        id: `bookmark-${item.id}`, title: item.title, subtitle: `${item.category || '未分类'} · ${item.url}`,
        icon: item.icon || '↗', kind: 'bookmark' as const, keywords: `${item.url} ${item.category || ''}`, url: item.url,
      }))),
      ...((todoResult.data || []).map((item) => ({
        id: `todo-${item.id}`, title: item.title, subtitle: item.is_completed ? '已完成的待办 · 在工作台查看' : '未完成的待办 · 在工作台查看',
        icon: item.is_completed ? '✓' : '☑', kind: 'todo' as const, keywords: 'todo task 待办 任务',
      }))),
      ...((noteResult.data || []).map((item) => ({
        id: `note-${item.id}`, title: item.title || '随手记', subtitle: (item.content || '').replace(/\s+/g, ' ').slice(0, 90) || '私人笔记 · 在工作台查看',
        icon: '✎', kind: 'note' as const, keywords: item.content || '',
      }))),
    ]
  } catch (error) {
    console.warn('Could not load command search data:', error)
  } finally {
    if (sequence === loadSequence) loading.value = false
  }
}

watch(() => user.value?.id, () => {
  loadSequence += 1
  records.value = []
  loading.value = false
  if (isOpen.value) void loadRecords()
})

async function openPalette() {
  isOpen.value = true
  query.value = ''
  activeIndex.value = 0
  await nextTick()
  inputEl.value?.focus()
  void loadRecords()
}

function closePalette() {
  isOpen.value = false
  query.value = ''
}

useDialogFocus(isOpen, paletteDialog, closePalette)

async function runItem(item: PaletteItem) {
  if (item.kind === 'bookmark' && item.url) {
    window.dispatchEvent(new CustomEvent('alaxee:bookmark-visited', { detail: { id: item.id.replace(/^bookmark-/, '') } }))
    window.open(item.url, '_blank', 'noopener,noreferrer')
    closePalette()
    return
  }
  if (item.kind === 'todo' || item.kind === 'note') {
    const recordId = item.id.slice(item.kind.length + 1)
    closePalette()
    await router.push(`/workspace?action=open-${item.kind}&item=${encodeURIComponent(recordId)}`)
    return
  }
  switch (item.action) {
    case 'home': await router.push('/'); break
    case 'workspace': await router.push('/workspace'); break
    case 'settings': await router.push('/settings'); break
    case 'customize-home':
      await router.push('/')
      await nextTick()
      window.dispatchEvent(new Event('alaxee:open-layout-editor'))
      break
    case 'login': await router.push('/login'); break
    case 'resource-library':
      window.dispatchEvent(new Event('alaxee:open-resource-library'))
      break
    case 'open-chatgpt':
      window.open('https://chatgpt.com/', '_blank', 'noopener,noreferrer')
      break
    case 'add-bookmark':
    case 'add-todo':
    case 'add-note':
      window.dispatchEvent(new CustomEvent('alaxee:quick-action', { detail: { kind: item.action.replace('add-', '') } }))
      break
    case 'search-web':
      window.open(`https://www.google.com/search?q=${encodeURIComponent(query.value.trim())}`, '_blank', 'noopener,noreferrer')
      break
  }
  closePalette()
}

function onInputKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % Math.max(filteredItems.value.length, 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeIndex.value = (activeIndex.value - 1 + Math.max(filteredItems.value.length, 1)) % Math.max(filteredItems.value.length, 1)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const item = filteredItems.value[activeIndex.value]
    if (item) void runItem(item)
  } else if (event.key === 'Escape') {
    closePalette()
  }
}

function onGlobalKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    if (isOpen.value) closePalette()
    else void openPalette()
  }
  if (event.key === 'Escape' && isOpen.value) closePalette()
}
function onOpenEvent() { void openPalette() }

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)
  window.addEventListener('alaxee:open-command-palette', onOpenEvent)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
  window.removeEventListener('alaxee:open-command-palette', onOpenEvent)
  loadSequence += 1
})
</script>

<template>
  <Teleport to="body">
    <div v-if="isOpen" class="command-backdrop" @click.self="closePalette">
      <section ref="paletteDialog" class="command-palette" role="dialog" aria-modal="true" aria-label="全局搜索与快速操作" tabindex="-1">
        <div class="command-search-row">
          <span class="command-search-symbol">⌕</span>
          <input ref="inputEl" v-model="query" type="search" placeholder="搜索入口、待办、笔记，或输入操作…" aria-label="全局搜索" @keydown="onInputKeydown" />
          <kbd>ESC</kbd>
          <button type="button" class="command-close" aria-label="关闭搜索" @click="closePalette">×</button>
        </div>
        <div class="command-results-head"><span>{{ query.trim() ? '搜索结果' : '快速操作' }}</span><span v-if="loading">正在同步…</span><span v-else>↑ ↓ 选择 · Enter 打开</span></div>
        <div class="command-results" role="listbox">
          <button v-for="(item, index) in filteredItems" :key="item.id" type="button" class="command-result" :class="{ active: index === activeIndex }" role="option" :aria-selected="index === activeIndex" @mouseenter="activeIndex = index" @click="runItem(item)">
            <span class="command-result-icon">{{ item.icon }}</span>
            <span class="command-result-copy"><strong>{{ item.title }}</strong><small>{{ item.subtitle }}</small></span>
            <span class="command-kind">{{ item.kind === 'bookmark' ? '入口' : item.kind === 'todo' ? '待办' : item.kind === 'note' ? '笔记' : '操作' }}</span>
          </button>
          <div v-if="!filteredItems.length && !loading" class="command-empty">没有匹配内容。试试搜索网页，或使用快速操作。</div>
        </div>
        <footer class="command-footer"><span>ALAXEE START</span><span>全局搜索 <kbd>Ctrl</kbd> + <kbd>K</kbd></span></footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.command-backdrop{position:fixed;inset:0;z-index:3000;display:flex;align-items:flex-start;justify-content:center;padding: min(15vh,120px) 18px 24px;background:rgba(8,12,24,.58);backdrop-filter:blur(12px)}
.command-palette{width:min(680px,100%);max-height:min(680px,78vh);overflow:hidden;border:1px solid var(--line,rgba(255,255,255,.16));border-radius:22px;background:var(--panel,rgba(21,27,43,.96));box-shadow:0 28px 90px rgba(0,0,0,.38);color:var(--text,#edf1ff);display:flex;flex-direction:column}
.command-search-row{display:flex;align-items:center;gap:12px;padding:18px 20px;border-bottom:1px solid var(--line,rgba(255,255,255,.12))}.command-search-symbol{font-size:25px;opacity:.7}.command-search-row input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:inherit;font:inherit;font-size:16px}.command-search-row input::placeholder{color:var(--muted,#8992a8)}
.command-search-row kbd,.command-footer kbd{border:1px solid var(--line,rgba(255,255,255,.2));border-radius:6px;padding:2px 6px;color:var(--muted,#a8b0c3);font-size:10px}.command-close{border:0;background:transparent;color:var(--muted,#a8b0c3);font-size:25px;line-height:1;cursor:pointer}
.command-results-head{display:flex;justify-content:space-between;padding:13px 20px 8px;color:var(--muted,#a8b0c3);font-size:11px;letter-spacing:.08em;text-transform:uppercase}.command-results{padding:4px 10px 12px;overflow-y:auto}.command-result{width:100%;display:flex;align-items:center;gap:12px;padding:12px 11px;text-align:left;border:1px solid transparent;border-radius:12px;background:transparent;color:inherit;cursor:pointer}.command-result:hover,.command-result.active{background:var(--soft,rgba(255,255,255,.07));border-color:var(--line,rgba(255,255,255,.12))}.command-result-icon{width:36px;height:36px;display:grid;place-items:center;flex:none;border-radius:11px;background:var(--soft,rgba(255,255,255,.08));font-size:18px}.command-result-copy{display:grid;gap:3px;flex:1;min-width:0}.command-result-copy strong{font-size:13px;font-weight:650}.command-result-copy small{font-size:11px;color:var(--muted,#a8b0c3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.command-kind{font-size:10px;color:var(--muted,#a8b0c3);padding:4px 7px;border-radius:99px;background:var(--soft,rgba(255,255,255,.06))}.command-empty{padding:34px 12px;text-align:center;color:var(--muted,#a8b0c3);font-size:13px}.command-footer{display:flex;justify-content:space-between;padding:11px 18px;border-top:1px solid var(--line,rgba(255,255,255,.12));color:var(--muted,#a8b0c3);font-size:10px;letter-spacing:.08em}
@media(max-width:600px){.command-backdrop{padding:8vh 10px 16px}.command-palette{border-radius:17px}.command-result{padding:10px 8px}.command-kind{display:none}}
</style>
