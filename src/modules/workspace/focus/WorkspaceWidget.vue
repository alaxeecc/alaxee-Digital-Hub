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
}>()
</script>

<template>
  <section class="workspace-teaser glass-panel workspace-focus-card" @pointermove="updatePointerSurface" @pointerleave="resetPointerSurface">
    <span class="workspace-pointer-aura" aria-hidden="true"></span>
    <div class="workspace-focus-head">
      <div>
        <span class="eyebrow">YOUR WORKSPACE</span>
        <h3>{{ isLoggedIn ? '今天的重点' : '创建自己的空间' }}</h3>
        <p>{{ isLoggedIn ? `${pendingTodoCount} 项待处理 · ${pinnedNotes.length} 条置顶笔记` : '登录后同步你的书签、待办和私人笔记。' }}</p>
      </div>
      <RouterLink :to="isLoggedIn ? '/workspace' : '/register'" class="primary-button compact">
        {{ isLoggedIn ? '打开工作台' : '创建账户' }} <ArrowUpRight :size="15" />
      </RouterLink>
    </div>
    <template v-if="isLoggedIn">
      <div class="workspace-focus-columns">
        <section class="workspace-focus-list">
          <strong>优先待办</strong>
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
        </section>
        <section class="workspace-focus-list">
          <strong>置顶笔记</strong>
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
        </section>
      </div>
    </template>
  </section>
</template>
