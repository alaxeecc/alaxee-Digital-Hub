<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ArrowUpRight, Check, Circle, ExternalLink, FileText, Plus, Trash2 } from 'lucide-vue-next'
import { supabase } from '../lib/supabase'
import { useAuth } from '../stores/auth'

type Bookmark = { id: string; title: string; url: string; icon: string; category: string; is_public: boolean }
type Todo = { id: string; title: string; is_completed: boolean; priority: string }
type Note = { id: string; title: string; content: string; updated_at: string }

const { user } = useAuth()
const bookmarks = ref<Bookmark[]>([])
const todos = ref<Todo[]>([])
const notes = ref<Note[]>([])
const busy = ref(true)
const error = ref('')
const bookmarkTitle = ref('')
const bookmarkUrl = ref('')
const todoTitle = ref('')
const noteTitle = ref('')
const noteContent = ref('')

async function loadWorkspace() {
  if (!user.value) return
  busy.value = true
  error.value = ''
  const [bookmarkResult, todoResult, noteResult] = await Promise.all([
    supabase.from('bookmarks').select('id,title,url,icon,category,is_public').eq('user_id', user.value.id).order('sort_order'),
    supabase.from('todos').select('id,title,is_completed,priority').eq('user_id', user.value.id).order('created_at', { ascending: false }).limit(30),
    supabase.from('notes').select('id,title,content,updated_at').eq('user_id', user.value.id).order('updated_at', { ascending: false }).limit(10),
  ])
  const firstError = bookmarkResult.error || todoResult.error || noteResult.error
  if (firstError) error.value = firstError.message
  bookmarks.value = (bookmarkResult.data || []) as Bookmark[]
  todos.value = (todoResult.data || []) as Todo[]
  notes.value = (noteResult.data || []) as Note[]
  busy.value = false
}

async function addBookmark() {
  if (!user.value || !bookmarkTitle.value.trim() || !bookmarkUrl.value.trim()) return
  let url = bookmarkUrl.value.trim()
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`
  try {
    const { error: insertError } = await supabase.from('bookmarks').insert({ user_id: user.value.id, title: bookmarkTitle.value.trim(), url, icon: '↗', category: 'General' })
    if (insertError) throw insertError
    bookmarkTitle.value = ''; bookmarkUrl.value = ''
    await loadWorkspace()
  } catch (err) { error.value = err instanceof Error ? err.message : '添加入口失败。' }
}

async function deleteBookmark(id: string) {
  const { error: deleteError } = await supabase.from('bookmarks').delete().eq('id', id)
  if (deleteError) error.value = deleteError.message
  else await loadWorkspace()
}

async function addTodo() {
  if (!user.value || !todoTitle.value.trim()) return
  const { error: insertError } = await supabase.from('todos').insert({ user_id: user.value.id, title: todoTitle.value.trim() })
  if (insertError) error.value = insertError.message
  else { todoTitle.value = ''; await loadWorkspace() }
}

async function toggleTodo(todo: Todo) {
  const { error: updateError } = await supabase.from('todos').update({ is_completed: !todo.is_completed }).eq('id', todo.id)
  if (updateError) error.value = updateError.message
  else await loadWorkspace()
}

async function deleteTodo(id: string) {
  const { error: deleteError } = await supabase.from('todos').delete().eq('id', id)
  if (deleteError) error.value = deleteError.message
  else await loadWorkspace()
}

async function addNote() {
  if (!user.value || !noteContent.value.trim()) return
  const { error: insertError } = await supabase.from('notes').insert({ user_id: user.value.id, title: noteTitle.value.trim() || '随手记', content: noteContent.value.trim() })
  if (insertError) error.value = insertError.message
  else { noteTitle.value = ''; noteContent.value = ''; await loadWorkspace() }
}

async function deleteNote(id: string) {
  const { error: deleteError } = await supabase.from('notes').delete().eq('id', id)
  if (deleteError) error.value = deleteError.message
  else await loadWorkspace()
}

onMounted(loadWorkspace)
</script>

<template>
  <section class="workspace-view">
    <div class="page-heading"><div><span class="eyebrow">PRIVATE SPACE</span><h1>我的工作台</h1><p>只有登录到此账户的人才能访问这些内容。</p></div><div class="user-avatar">{{ (user?.email?.[0] || 'A').toUpperCase() }}</div></div>
    <p v-if="error" class="form-error">{{ error }}</p>
    <p v-if="busy" class="muted-line">正在读取你的数据…</p>
    <div class="workspace-grid">
      <section class="content-card glass-panel bookmarks-panel">
        <div class="card-heading"><div><span class="eyebrow">QUICK ACCESS</span><h2>我的快捷入口</h2></div><span class="count-pill">{{ bookmarks.length }}</span></div>
        <form class="inline-add" @submit.prevent="addBookmark"><input v-model="bookmarkTitle" placeholder="网站名称" aria-label="网站名称" required /><input v-model="bookmarkUrl" placeholder="https://example.com" aria-label="网站网址" required /><button class="square-add" type="submit" aria-label="添加"><Plus :size="18" /></button></form>
        <div v-if="bookmarks.length" class="managed-list"><div v-for="item in bookmarks" :key="item.id" class="managed-item"><span class="list-icon">{{ item.icon || '↗' }}</span><div class="managed-main"><strong>{{ item.title }}</strong><a :href="item.url" target="_blank" rel="noopener noreferrer">{{ item.url }} <ExternalLink :size="11" /></a></div><span class="visibility-tag" :class="item.is_public ? 'public' : 'private'">{{ item.is_public ? '公开' : '私人' }}</span><button class="quiet-icon" @click="deleteBookmark(item.id)" aria-label="删除入口"><Trash2 :size="15" /></button></div></div>
        <p v-else class="empty-state">还没有快捷入口。添加你常用的网站吧。</p>
      </section>

      <section class="content-card glass-panel todo-panel">
        <div class="card-heading"><div><span class="eyebrow">TODAY</span><h2>待办事项</h2></div><span class="count-pill">{{ todos.filter(t => !t.is_completed).length }} 未完成</span></div>
        <form class="inline-add" @submit.prevent="addTodo"><input v-model="todoTitle" placeholder="添加一项任务…" aria-label="新的待办" required /><button class="square-add" type="submit" aria-label="添加任务"><Plus :size="18" /></button></form>
        <div v-if="todos.length" class="managed-list"><div v-for="todo in todos" :key="todo.id" class="managed-item todo-row"><button class="todo-toggle" :aria-label="todo.is_completed ? '标记未完成' : '标记完成'" @click="toggleTodo(todo)"><Check v-if="todo.is_completed" :size="15" /><Circle v-else :size="15" /></button><span class="todo-title" :class="{ completed: todo.is_completed }">{{ todo.title }}</span><button class="quiet-icon" @click="deleteTodo(todo.id)" aria-label="删除任务"><Trash2 :size="15" /></button></div></div>
        <p v-else class="empty-state">今天还没有任务。先从一件小事开始。</p>
      </section>

      <section class="content-card glass-panel notes-panel">
        <div class="card-heading"><div><span class="eyebrow">PRIVATE NOTES</span><h2>快速笔记</h2></div><FileText :size="19" class="muted-icon" /></div>
        <form class="note-compose" @submit.prevent="addNote"><input v-model="noteTitle" placeholder="笔记标题（可选）" aria-label="笔记标题" /><textarea v-model="noteContent" placeholder="记录一个想法、链接或待处理事项…" aria-label="笔记内容" rows="3" required></textarea><button class="primary-button compact" type="submit">保存笔记 <ArrowUpRight :size="15" /></button></form>
        <div v-if="notes.length" class="notes-list"><article v-for="note in notes" :key="note.id" class="note-item"><div class="note-item-head"><strong>{{ note.title }}</strong><button class="quiet-icon" @click="deleteNote(note.id)" aria-label="删除笔记"><Trash2 :size="14" /></button></div><p>{{ note.content }}</p><time>{{ new Date(note.updated_at).toLocaleString() }}</time></article></div>
        <p v-else class="empty-state">保存的笔记只属于当前账户。</p>
      </section>

      <section class="content-card glass-panel account-panel"><span class="eyebrow">YOUR SPACE</span><h2>个人空间设置</h2><p>管理主页主题、天气城市、公开资料和快捷入口权限。</p><RouterLink to="/settings" class="primary-button compact">打开设置 <ArrowUpRight :size="15" /></RouterLink></section>
    </div>
  </section>
</template>
