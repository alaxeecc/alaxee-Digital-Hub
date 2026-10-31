<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { X, Check, ExternalLink } from '@lucide/vue'
import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { useAuth } from '../stores/auth'
import { buildQuickActionPayload, type QuickActionKind } from '../lib/quick-actions.mjs'

const { user } = useAuth()
const kind = ref<QuickActionKind | null>(null)
const isOpen = computed(() => kind.value !== null)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const form = ref({ title: '', url: '', icon: '↗', category: '常用', priority: 'normal', due_at: '', content: '' })
const firstInput = ref<HTMLInputElement | null>(null)
let noticeTimer: number | undefined
let requestUserId = ''

function resetForm() {
  form.value = { title: '', url: '', icon: '↗', category: '常用', priority: 'normal', due_at: '', content: '' }
  error.value = ''
}

async function openFor(action: QuickActionKind) {
  if (!user.value || !isSupabaseConfigured) {
    notice.value = '请先登录并连接 Supabase，再使用个人快速操作。'
    if (noticeTimer) window.clearTimeout(noticeTimer)
    noticeTimer = window.setTimeout(() => { notice.value = '' }, 3200)
    return
  }
  requestUserId = user.value.id
  resetForm()
  kind.value = action
  await nextTick()
  firstInput.value?.focus()
}

function close() {
  if (busy.value) return
  kind.value = null
  error.value = ''
}

function onQuickAction(event: Event) {
  const detail = (event as CustomEvent<{ kind?: string }>).detail
  if (detail?.kind === 'bookmark' || detail?.kind === 'todo' || detail?.kind === 'note') {
    void openFor(detail.kind)
  }
}

async function save() {
  const action = kind.value
  const userId = user.value?.id
  if (!action || !userId || userId !== requestUserId || !isSupabaseConfigured) {
    error.value = '登录状态已变化，请重新打开快速操作。'
    return
  }
  busy.value = true
  error.value = ''
  try {
    let sortOrder = 0
    if (action === 'bookmark') {
      const { data, error: orderError } = await supabase.from('bookmarks')
        .select('sort_order').eq('user_id', userId).order('sort_order', { ascending: false }).limit(1).maybeSingle()
      if (orderError) throw orderError
      if (data && Number.isInteger(data.sort_order)) {
        sortOrder = Number(data.sort_order) + 1
      }
    }
    if (action === 'bookmark') {
      const payload = buildQuickActionPayload('bookmark', form.value, userId, sortOrder)
      const { error: insertError } = await supabase.from('bookmarks').insert(payload)
      if (insertError) throw insertError
    } else if (action === 'todo') {
      const payload = buildQuickActionPayload('todo', form.value, userId)
      const { error: insertError } = await supabase.from('todos').insert(payload)
      if (insertError) throw insertError
    } else {
      const payload = buildQuickActionPayload('note', form.value, userId)
      const { error: insertError } = await supabase.from('notes').insert(payload)
      if (insertError) throw insertError
    }
    if (user.value?.id !== userId) throw new Error('账号已切换，本次操作结果需要重新确认。')

    const labels = { bookmark: '快捷入口已添加', todo: '待办已创建', note: '笔记已保存' }
    notice.value = labels[action]
    window.dispatchEvent(new CustomEvent('alaxee:workspace-data-updated', { detail: { kind: action } }))
    kind.value = null
    resetForm()
    if (noticeTimer) window.clearTimeout(noticeTimer)
    noticeTimer = window.setTimeout(() => { notice.value = '' }, 2800)
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '保存失败，请稍后重试。'
  } finally {
    busy.value = false
  }
}

function onGlobalKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isOpen.value) close()
}

watch(() => user.value?.id, (nextUserId) => {
  if (isOpen.value && nextUserId !== requestUserId) close()
})

onMounted(() => {
  window.addEventListener('alaxee:quick-action', onQuickAction)
  window.addEventListener('keydown', onGlobalKeydown)
})
onUnmounted(() => {
  window.removeEventListener('alaxee:quick-action', onQuickAction)
  window.removeEventListener('keydown', onGlobalKeydown)
  if (noticeTimer) window.clearTimeout(noticeTimer)
})
</script>

<template>
  <Teleport to="body">
    <div v-if="isOpen" class="quick-action-backdrop" @click.self="close">
      <section class="quick-action-dialog" role="dialog" aria-modal="true" :aria-labelledby="'quick-action-title'">
        <header class="quick-action-header">
          <div>
            <span class="eyebrow">QUICK ACTION</span>
            <h2 id="quick-action-title">{{ kind === 'bookmark' ? '添加快捷入口' : kind === 'todo' ? '新建待办' : '新建笔记' }}</h2>
            <p>无需离开当前页面，保存后会自动同步到你的工作台。</p>
          </div>
          <button class="icon-button" type="button" aria-label="关闭" :disabled="busy" @click="close"><X :size="17" /></button>
        </header>

        <form class="quick-action-form" @submit.prevent="save">
          <template v-if="kind === 'bookmark'">
            <label class="field-label">入口名称<input ref="firstInput" v-model="form.title" class="text-input" maxlength="80" placeholder="例如：GitHub" required /></label>
            <label class="field-label">网站网址<input v-model="form.url" class="text-input" inputmode="url" placeholder="https://example.com" required /></label>
            <div class="quick-action-fields-row">
              <label class="field-label">图标<input v-model="form.icon" class="text-input" maxlength="32" placeholder="↗" /></label>
              <label class="field-label">分类<input v-model="form.category" class="text-input" maxlength="40" placeholder="常用" /></label>
            </div>
            <p class="quick-action-hint"><ExternalLink :size="14" /> 新建入口默认设为私人，不会出现在公开主页。</p>
          </template>

          <template v-else-if="kind === 'todo'">
            <label class="field-label">待办内容<input ref="firstInput" v-model="form.title" class="text-input" maxlength="240" placeholder="接下来要完成什么？" required /></label>
            <div class="quick-action-fields-row">
              <label class="field-label">优先级<select v-model="form.priority" class="text-input"><option value="high">高</option><option value="normal">普通</option><option value="low">低</option></select></label>
              <label class="field-label">截止时间<input v-model="form.due_at" class="text-input" type="datetime-local" /></label>
            </div>
          </template>

          <template v-else-if="kind === 'note'">
            <label class="field-label">标题（可选）<input ref="firstInput" v-model="form.title" class="text-input" maxlength="120" placeholder="随手记" /></label>
            <label class="field-label">笔记内容<textarea v-model="form.content" class="text-input quick-action-textarea" maxlength="50000" rows="6" placeholder="记录想法、链接或临时信息…" required></textarea></label>
          </template>

          <p v-if="error" class="form-error" role="alert">{{ error }}</p>
          <footer class="quick-action-footer">
            <button class="secondary-button" type="button" :disabled="busy" @click="close">取消</button>
            <button class="primary-button" type="submit" :disabled="busy"><Check :size="16" /> {{ busy ? '保存中…' : '保存' }}</button>
          </footer>
        </form>
      </section>
    </div>
    <div v-if="notice" class="quick-action-toast" role="status" aria-live="polite">{{ notice }}</div>
  </Teleport>
</template>

<style scoped>
.quick-action-backdrop{position:fixed;inset:0;z-index:3100;display:grid;place-items:center;padding:20px;background:rgba(7,11,22,.62);backdrop-filter:blur(12px)}
.quick-action-dialog{width:min(520px,100%);max-height:min(85vh,760px);overflow:auto;padding:24px;border:1px solid var(--line,rgba(255,255,255,.15));border-radius:22px;background:var(--panel,rgba(21,27,43,.97));box-shadow:0 28px 90px rgba(0,0,0,.42);color:var(--text,#edf1ff)}
.quick-action-header{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;margin-bottom:22px}.quick-action-header h2{margin:5px 0 6px;font-size:22px}.quick-action-header p{margin:0;color:var(--muted,#a8b0c3);font-size:12px;line-height:1.6}
.quick-action-form{display:grid;gap:15px}.quick-action-fields-row{display:grid;grid-template-columns:1fr 1fr;gap:12px}.quick-action-form .field-label{display:grid;gap:7px;color:var(--muted,#a8b0c3);font-size:12px}.quick-action-form .text-input{width:100%;min-width:0;box-sizing:border-box}.quick-action-textarea{resize:vertical;min-height:120px;font:inherit;line-height:1.6}.quick-action-hint{display:flex;align-items:center;gap:7px;margin:0;color:var(--muted,#a8b0c3);font-size:11px}.quick-action-footer{display:flex;justify-content:flex-end;gap:10px;padding-top:5px}.quick-action-toast{position:fixed;z-index:3200;left:50%;bottom:28px;transform:translateX(-50%);padding:11px 17px;border:1px solid var(--line,rgba(255,255,255,.18));border-radius:999px;background:var(--panel,rgba(21,27,43,.97));box-shadow:0 12px 36px rgba(0,0,0,.3);color:var(--text,#edf1ff);font-size:13px}
@media(max-width:520px){.quick-action-backdrop{padding:10px;align-items:end}.quick-action-dialog{padding:20px;border-radius:20px 20px 14px 14px;max-height:90vh}.quick-action-fields-row{grid-template-columns:1fr}.quick-action-toast{bottom:18px;max-width:calc(100% - 30px);white-space:nowrap}}
</style>
