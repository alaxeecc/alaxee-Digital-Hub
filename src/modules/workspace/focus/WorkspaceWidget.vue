<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'
import { RouterLink } from 'vue-router'
import { resetPointerSurface, updatePointerSurface } from '../../../lib/pointer-surface'
import { formatDueDate, type FocusTodo } from '../../../lib/workspace-preferences'

type NotePreview = {
  id: string
  title: string
  content: string
  is_pinned: boolean
  updated_at: string
}

defineProps<{
  isLoggedIn: boolean
  pendingTodoCount: number
  pinnedNotes: NotePreview[]
  focusTodos: FocusTodo[]
  isTodosLoading?: boolean
  isNotesLoading?: boolean
}>()
</script>

<template>
  <section class="workspace-teaser glass-panel workspace-focus-card" @pointermove="updatePointerSurface" @pointerleave="resetPointerSurface">
    <span class="workspace-pointer-aura" aria-hidden="true"></span>
    <div class="workspace-focus-head">
      <div>
        <span class="eyebrow">YOUR WORKSPACE</span>
        <h3>{{ isLoggedIn ? '今天的重点' : '创建自己的空间' }}</h3>
        <p>{{ isLoggedIn ? (isTodosLoading || isNotesLoading ? '正在同步工作台内容…' : `${pendingTodoCount} 项待处理 · ${pinnedNotes.length} 条置顶笔记`) : '登录后同步你的书签、待办和私人笔记。' }}</p>
      </div>
      <RouterLink :to="isLoggedIn ? '/workspace' : '/register'" class="primary-button compact">
        {{ isLoggedIn ? '打开工作台' : '创建账户' }} <ArrowUpRight :size="15" />
      </RouterLink>
    </div>
    <template v-if="isLoggedIn">
      <div class="workspace-focus-columns">
        <section class="workspace-focus-list">
          <strong>优先待办</strong>
          <div v-if="isTodosLoading" class="workspace-focus-skeleton-list" aria-label="正在加载待办" aria-busy="true">
            <span v-for="index in 3" :key="index" class="workspace-focus-skeleton-item"></span>
          </div>
          <template v-else>
          <RouterLink
            v-for="todo in focusTodos"
            :key="todo.id"
            :to="{ path: '/workspace', query: { action: 'open-todo', item: todo.id } }"
            class="workspace-focus-item"
            @pointermove="updatePointerSurface"
            @pointerleave="resetPointerSurface"
          >
            <span class="focus-priority" :class="`priority-${todo.priority}`"></span>
            <span>{{ todo.title }}</span>
            <small>{{ formatDueDate(todo.due_at) }}</small>
          </RouterLink>
          <p v-if="!focusTodos.length" class="workspace-focus-empty">目前没有未完成任务。</p>
          </template>
        </section>
        <section class="workspace-focus-list">
          <strong>置顶笔记</strong>
          <div v-if="isNotesLoading" class="workspace-focus-skeleton-list" aria-label="正在加载笔记" aria-busy="true">
            <span v-for="index in 2" :key="index" class="workspace-focus-skeleton-item"></span>
          </div>
          <template v-else>
          <RouterLink
            v-for="note in pinnedNotes"
            :key="note.id"
            :to="{ path: '/workspace', query: { action: 'open-note', item: note.id } }"
            class="workspace-focus-item note-focus-item"
            @pointermove="updatePointerSurface"
            @pointerleave="resetPointerSurface"
          >
            <span>📌</span>
            <span>{{ note.title || '随手记' }}</span>
            <small>打开</small>
          </RouterLink>
          <p v-if="!pinnedNotes.length" class="workspace-focus-empty">在工作台置顶重要笔记。</p>
          </template>
        </section>
      </div>
    </template>
  </section>
</template>


<style scoped>
.workspace-focus-skeleton-list {
  display: grid;
  gap: 7px;
  margin-top: 9px;
}
.workspace-focus-skeleton-item {
  position: relative;
  display: block;
  min-height: 34px;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 10px;
  background:
    linear-gradient(110deg, transparent 28%, color-mix(in srgb, var(--surface-strong) 58%, transparent) 48%, transparent 68%),
    color-mix(in srgb, var(--surface) 84%, transparent);
  background-size: 220% 100%, 100% 100%;
  animation: workspace-loading-shimmer 1.7s ease-in-out infinite;
}
@keyframes workspace-loading-shimmer {
  to { background-position: -220% 0, 0 0; }
}
@media (prefers-reduced-motion: reduce) {
  .workspace-focus-skeleton-item { animation: none; }
}
</style>
