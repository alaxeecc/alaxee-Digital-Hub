<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowDownToLine, Check, X } from '@lucide/vue'
import { supabase } from '../lib/supabase'
import { useAuth } from '../stores/auth'
import { buildPersonalShortcutRows, getMissingPersonalShortcuts, PERSONAL_SHORTCUTS } from '../lib/personal-shortcuts.mjs'

type ExistingBookmark = { url: string; sort_order: number }
const props = defineProps<{ existingBookmarks: ExistingBookmark[] }>()
const emit = defineEmits<{ imported: [] }>()
const { user } = useAuth()
const open = ref(false)
const busy = ref(false)
const error = ref('')
const selectedIds = ref<string[]>([])
const missing = computed(() => getMissingPersonalShortcuts(props.existingBookmarks))
const alreadyAdded = computed(() => PERSONAL_SHORTCUTS.length - missing.value.length)

function openImporter() {
  error.value = ''
  selectedIds.value = missing.value.map((item) => item.id)
  open.value = true
}

function closeImporter() {
  if (busy.value) return
  open.value = false
}

function toggleSelection(id: string) {
  selectedIds.value = selectedIds.value.includes(id)
    ? selectedIds.value.filter((item) => item !== id)
    : [...selectedIds.value, id]
}

async function importSelected() {
  const userId = user.value?.id
  if (!userId) { error.value = '登录状态已失效，请重新登录。'; return }
  const rows = buildPersonalShortcutRows(props.existingBookmarks, selectedIds.value).map((row) => ({ ...row, user_id: userId }))
  if (!rows.length) { error.value = '请至少选择一个尚未添加的入口。'; return }
  busy.value = true
  error.value = ''
  try {
    const { error: insertError } = await supabase.from('bookmarks').insert(rows)
    if (insertError) throw insertError
    if (user.value?.id !== userId) throw new Error('账号已切换，请重新确认导入结果。')
    open.value = false
    emit('imported')
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '导入失败，请稍后重试。'
  } finally {
    busy.value = false
  }
}

watch(() => user.value?.id, () => { if (open.value) closeImporter() })
</script>

<template>
  <button class="secondary-button compact personal-import-trigger" type="button" @click="openImporter"><ArrowDownToLine :size="15" /> 导入我的个人入口</button>
  <Teleport to="body">
    <div v-if="open" class="layout-editor-backdrop personal-import-backdrop" @click.self="closeImporter">
      <section class="bookmark-editor glass-panel personal-import-dialog" role="dialog" aria-modal="true" aria-labelledby="personal-import-title">
        <header class="editor-header">
          <div><span class="eyebrow">YOUR LINKS</span><h2 id="personal-import-title">导入我的个人入口</h2><p>把你之前使用的服务和 GitHub 一次加入工作台。</p></div>
          <button class="icon-button" type="button" aria-label="关闭" :disabled="busy" @click="closeImporter"><X :size="17" /></button>
        </header>
        <div class="personal-import-list">
          <label v-for="item in missing" :key="item.id" class="personal-import-row">
            <input type="checkbox" :checked="selectedIds.includes(item.id)" @change="toggleSelection(item.id)" />
            <span class="personal-import-icon">{{ item.icon }}</span>
            <span class="personal-import-copy"><strong>{{ item.title }}</strong><small>{{ item.url }}</small></span>
            <span class="visibility-tag private">私人</span>
          </label>
        </div>
        <p v-if="alreadyAdded" class="personal-import-hint">已自动跳过 {{ alreadyAdded }} 个已经存在的入口，不会重复添加。</p>
        <p v-if="!missing.length" class="personal-import-hint">这组个人入口已经全部存在，不需要重复导入。</p>
        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        <footer class="editor-actions">
          <button class="secondary-button" type="button" :disabled="busy" @click="closeImporter">取消</button>
          <button class="primary-button" type="button" :disabled="busy || !selectedIds.length || !missing.length" @click="importSelected"><Check :size="16" /> {{ busy ? '正在导入…' : `导入选中的 ${selectedIds.length} 个入口` }}</button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.personal-import-trigger{white-space:nowrap}.personal-import-backdrop{z-index:3050}.personal-import-dialog{width:min(580px,calc(100% - 28px));max-height:min(84vh,720px);overflow:auto}.personal-import-list{display:grid;gap:8px;max-height:48vh;overflow:auto}.personal-import-row{display:flex;align-items:center;gap:12px;padding:11px 12px;border:1px solid var(--line,rgba(255,255,255,.1));border-radius:13px;background:var(--soft,rgba(255,255,255,.035));cursor:pointer}.personal-import-row input{width:16px;height:16px;accent-color:var(--accent,#7c9cff)}.personal-import-icon{width:34px;height:34px;display:grid;place-items:center;flex:none;border-radius:10px;background:var(--soft,rgba(255,255,255,.09));font-size:18px}.personal-import-copy{display:grid;gap:3px;flex:1;min-width:0}.personal-import-copy strong{font-size:13px}.personal-import-copy small{color:var(--muted,#a8b0c3);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.personal-import-hint{margin:12px 0 0;color:var(--muted,#a8b0c3);font-size:11px;line-height:1.6}@media(max-width:600px){.personal-import-row{gap:8px;padding:9px}.personal-import-dialog .editor-actions{position:sticky;bottom:0;background:var(--panel,rgba(21,27,43,.97));padding-top:12px}}
</style>
