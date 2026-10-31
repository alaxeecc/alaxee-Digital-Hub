<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowDownToLine, Check, FileJson, X } from '@lucide/vue'
import { supabase } from '../lib/supabase'
import { useAuth } from '../stores/auth'
import { buildPrivateBookmarkRows, MAX_BOOKMARK_IMPORT_FILE_SIZE, normalizeBookmarkImportUrl, parseBookmarkImportDocument, type ImportedBookmark } from '../lib/bookmark-import-utils.mjs'

type ExistingBookmark = { url: string; sort_order: number }
const props = defineProps<{ existingBookmarks: ExistingBookmark[] }>()
const emit = defineEmits<{ imported: [] }>()
const { user } = useAuth()
const open = ref(false)
const busy = ref(false)
const error = ref('')
const info = ref('')
const fileName = ref('')
const parsedBookmarks = ref<ImportedBookmark[]>([])
const selectedUrls = ref<string[]>([])
const inputEl = ref<HTMLInputElement | null>(null)
const duplicateCount = ref(0)
const availableBookmarks = computed(() => parsedBookmarks.value.filter((item) => !props.existingBookmarks.some((existing) => normalizeBookmarkImportUrl(existing.url) === normalizeBookmarkImportUrl(item.url))))
const allSelected = computed(() => availableBookmarks.value.length > 0 && selectedUrls.value.length === availableBookmarks.value.length)

function openDialog() {
  error.value = ''
  info.value = ''
  fileName.value = ''
  parsedBookmarks.value = []
  selectedUrls.value = []
  duplicateCount.value = 0
  open.value = true
}
function closeDialog() {
  if (busy.value) return
  open.value = false
}
function toggleAll() {
  selectedUrls.value = allSelected.value ? [] : availableBookmarks.value.map((item) => normalizeBookmarkImportUrl(item.url))
}
function toggleItem(item: ImportedBookmark) {
  const key = normalizeBookmarkImportUrl(item.url)
  selectedUrls.value = selectedUrls.value.includes(key) ? selectedUrls.value.filter((url) => url !== key) : [...selectedUrls.value, key]
}
async function handleFileChange(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  error.value = ''
  info.value = ''
  if (file.size > MAX_BOOKMARK_IMPORT_FILE_SIZE) {
    error.value = '书签文件不能超过 1 MB。'
    return
  }
  try {
    const parsed = parseBookmarkImportDocument(await file.text())
    fileName.value = file.name
    parsedBookmarks.value = parsed.bookmarks
    duplicateCount.value = parsed.bookmarks.length - availableBookmarks.value.length
    selectedUrls.value = availableBookmarks.value.map((item) => normalizeBookmarkImportUrl(item.url))
    info.value = `已读取「${parsed.title}」，共 ${parsed.bookmarks.length} 个入口。重复项已自动跳过。`
  } catch (caught) {
    parsedBookmarks.value = []
    selectedUrls.value = []
    error.value = caught instanceof Error ? caught.message : '无法读取书签文件。'
  } finally {
    ;(event.target as HTMLInputElement).value = ''
  }
}
async function importSelected() {
  const userId = user.value?.id
  if (!userId) { error.value = '登录状态已失效，请重新登录。'; return }
  if (busy.value) return
  const selected = availableBookmarks.value.filter((item) => selectedUrls.value.includes(normalizeBookmarkImportUrl(item.url)))
  let rows
  try { rows = buildPrivateBookmarkRows(props.existingBookmarks, selected, userId) }
  catch (caught) { error.value = caught instanceof Error ? caught.message : '书签内容无效。'; return }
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
watch(() => user.value?.id, () => { if (open.value) closeDialog() })
</script>

<template>
  <button class="secondary-button compact bookmark-json-import-trigger" type="button" @click="openDialog"><ArrowDownToLine :size="15" /> 导入私人书签</button>
  <Teleport to="body">
    <div v-if="open" class="layout-editor-backdrop bookmark-json-import-backdrop" @click.self="closeDialog">
      <section class="bookmark-editor glass-panel bookmark-json-import-dialog" role="dialog" aria-modal="true" aria-labelledby="bookmark-json-import-title">
        <header class="editor-header"><div><span class="eyebrow">PRIVATE BOOKMARKS</span><h2 id="bookmark-json-import-title">导入私人书签</h2><p>从本地 JSON 文件导入到当前账户；所有新入口都会设为私人。</p></div><button class="icon-button" type="button" aria-label="关闭" :disabled="busy" @click="closeDialog"><X :size="17" /></button></header>
        <input ref="inputEl" class="visually-hidden" type="file" accept="application/json,.json" @change="handleFileChange" />
        <button class="bookmark-json-file-picker" type="button" @click="inputEl?.click()"><FileJson :size="20"/><span><strong>{{ fileName || '选择书签 JSON 文件' }}</strong><small>最大 1 MB · 只接收 Alaxee 书签文件</small></span><ArrowDownToLine :size="15"/></button>
        <p v-if="info" class="bookmark-json-import-info">{{ info }} <span v-if="duplicateCount">已跳过 {{ duplicateCount }} 个文件内重复项或已存在入口。</span></p>
        <div v-if="availableBookmarks.length" class="bookmark-json-import-list">
          <label class="bookmark-json-import-all"><input type="checkbox" :checked="allSelected" @change="toggleAll"/> 全选尚未添加的入口（{{ availableBookmarks.length }}）</label>
          <label v-for="item in availableBookmarks" :key="item.url" class="bookmark-json-import-row"><input type="checkbox" :checked="selectedUrls.includes(normalizeBookmarkImportUrl(item.url))" @change="toggleItem(item)"/><span class="bookmark-json-import-icon">{{ item.icon }}</span><span class="bookmark-json-import-copy"><strong>{{ item.title }}</strong><small>{{ item.category }} · {{ item.url }}</small></span><span class="visibility-tag private">私人</span></label>
        </div>
        <p v-else-if="fileName && !error" class="bookmark-json-import-info">这些入口已经全部存在，不需要重复导入。</p>
        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        <footer class="editor-actions"><button class="secondary-button" type="button" :disabled="busy" @click="closeDialog">取消</button><button class="primary-button" type="button" :disabled="busy || !selectedUrls.length" @click="importSelected"><Check :size="16"/> {{ busy ? '正在导入…' : `导入选中的 ${selectedUrls.length} 个入口` }}</button></footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.bookmark-json-import-trigger{white-space:nowrap}.bookmark-json-import-backdrop{z-index:3060}.bookmark-json-import-dialog{width:min(620px,calc(100% - 28px));max-height:min(86vh,760px);overflow:auto}.bookmark-json-file-picker{display:flex;align-items:center;gap:12px;width:100%;padding:14px;border:1px dashed var(--line,rgba(255,255,255,.2));border-radius:13px;background:var(--soft,rgba(255,255,255,.04));color:var(--text);text-align:left;cursor:pointer}.bookmark-json-file-picker>span{display:grid;gap:3px;flex:1}.bookmark-json-file-picker strong{font-size:12px}.bookmark-json-file-picker small{color:var(--muted);font-size:10px}.bookmark-json-import-info{margin:10px 0;color:var(--muted);font-size:11px;line-height:1.6}.bookmark-json-import-list{display:grid;gap:7px;max-height:38vh;overflow:auto;margin-top:12px}.bookmark-json-import-all,.bookmark-json-import-row{display:flex;align-items:center;gap:10px;padding:10px 11px;border:1px solid var(--line,rgba(255,255,255,.1));border-radius:11px;background:var(--soft,rgba(255,255,255,.035));cursor:pointer}.bookmark-json-import-all{font-size:11px;font-weight:650}.bookmark-json-import-row input,.bookmark-json-import-all input{width:15px;height:15px;accent-color:var(--accent,#7c9cff)}.bookmark-json-import-icon{width:32px;height:32px;display:grid;place-items:center;border-radius:9px;background:var(--accent-soft,rgba(125,145,255,.12));font-size:17px}.bookmark-json-import-copy{display:grid;gap:3px;flex:1;min-width:0}.bookmark-json-import-copy strong{font-size:12px}.bookmark-json-import-copy small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--muted);font-size:10px}@media(max-width:600px){.bookmark-json-import-row{gap:7px;padding:8px}.bookmark-json-import-dialog .editor-actions{position:sticky;bottom:0;background:var(--panel,rgba(21,27,43,.97));padding-top:12px}}
</style>
