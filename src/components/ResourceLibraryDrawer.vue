<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ArrowUpRight, BookOpen, Check, Plus, Search, X } from '@lucide/vue'
import { supabase } from '../lib/supabase'
import { useAuth } from '../stores/auth'
import { PUBLIC_RESOURCES, RESOURCE_CATEGORIES, searchPublicResources, type PublicResource } from '../lib/resource-catalog.mjs'
import { normalizeBookmarkImportUrl } from '../lib/bookmark-import-utils.mjs'

const { user } = useAuth()
const open = ref(false)
const query = ref('')
const activeCategory = ref('全部')
const busyId = ref('')
const savedIds = ref<string[]>([])
const feedback = ref('')
const error = ref('')
const categories = computed(() => ['全部', ...RESOURCE_CATEGORIES])
const filteredResources = computed(() => searchPublicResources(PUBLIC_RESOURCES, query.value, activeCategory.value))

function showLibrary() {
  open.value = true
  query.value = ''
  activeCategory.value = '全部'
  feedback.value = ''
  error.value = ''
}
function closeLibrary() {
  if (busyId.value) return
  open.value = false
}
function onOpenEvent() { showLibrary() }
function onGlobalKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) closeLibrary()
}

async function addToMyBookmarks(item: PublicResource) {
  const userId = user.value?.id
  if (!userId) {
    error.value = '登录后才能把公共书签添加到自己的工作台。'
    return
  }
  if (busyId.value) return
  busyId.value = item.id
  error.value = ''
  feedback.value = ''
  try {
    const { data: existingRows, error: duplicateError } = await supabase
      .from('bookmarks').select('id,url').eq('user_id', userId)
    if (duplicateError) throw duplicateError
    if (user.value?.id !== userId) throw new Error('登录账号已切换，请重新操作。')
    const targetUrl = normalizeBookmarkImportUrl(item.url)
    const duplicate = existingRows?.some((row) => normalizeBookmarkImportUrl(row.url) === targetUrl)
    if (duplicate) {
      savedIds.value = [...new Set([...savedIds.value, item.id])]
      feedback.value = `「${item.title}」已经在你的快捷入口中。`
      return
    }
    const { data: lastRows, error: orderError } = await supabase
      .from('bookmarks').select('sort_order').eq('user_id', userId).order('sort_order', { ascending: false }).limit(1)
    if (orderError) throw orderError
    const maxOrder = Number(lastRows?.[0]?.sort_order)
    const sortOrder = Number.isFinite(maxOrder) ? maxOrder + 1 : 0
    const { error: insertError } = await supabase.from('bookmarks').insert({
      user_id: userId,
      title: item.title,
      url: item.url,
      icon: item.icon,
      category: item.category,
      is_public: false,
      sort_order: sortOrder,
    })
    if (insertError) throw insertError
    if (user.value?.id !== userId) throw new Error('账号已切换，请重新确认添加结果。')
    savedIds.value = [...new Set([...savedIds.value, item.id])]
    feedback.value = `已将「${item.title}」添加到你的私人快捷入口。`
    window.dispatchEvent(new Event('alaxee:workspace-data-updated'))
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '添加书签失败，请稍后重试。'
  } finally {
    busyId.value = ''
  }
}

watch(() => user.value?.id, () => { savedIds.value = []; error.value = ''; feedback.value = '' })
onMounted(() => {
  window.addEventListener('alaxee:open-resource-library', onOpenEvent)
  window.addEventListener('keydown', onGlobalKeydown)
})
onUnmounted(() => {
  window.removeEventListener('alaxee:open-resource-library', onOpenEvent)
  window.removeEventListener('keydown', onGlobalKeydown)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="resource-library">
      <div v-if="open" class="resource-library-backdrop" @click.self="closeLibrary">
        <aside class="resource-library-drawer" role="dialog" aria-modal="true" aria-labelledby="resource-library-title">
          <header class="resource-library-header">
            <div class="resource-library-brand"><span class="resource-library-mark"><BookOpen :size="19" /></span><div><span class="eyebrow">ALAXEE COLLECTION</span><h2 id="resource-library-title">资源书签库</h2><p>常用开发、云服务和效率工具，随用随收藏。</p></div></div>
            <button class="icon-button" type="button" aria-label="关闭资源书签库" @click="closeLibrary"><X :size="18" /></button>
          </header>
          <label class="resource-library-search"><Search :size="16"/><input v-model="query" type="search" placeholder="搜索工具、网站或用途…" aria-label="搜索公共资源" /></label>
          <div class="resource-library-layout">
            <nav class="resource-library-categories" aria-label="资源分类">
              <button v-for="category in categories" :key="category" type="button" :class="{ active: activeCategory === category }" @click="activeCategory = category">{{ category }}</button>
            </nav>
            <div class="resource-library-results">
              <div class="resource-library-results-head"><strong>{{ activeCategory === '全部' ? '全部资源' : activeCategory }}</strong><span>{{ filteredResources.length }} 个网站</span></div>
              <article v-for="item in filteredResources" :key="item.id" class="resource-library-card">
                <div class="resource-library-card-top"><span class="resource-library-icon">{{ item.icon }}</span><span class="resource-library-category">{{ item.category }}</span></div>
                <h3>{{ item.title }}</h3><p>{{ item.description }}</p>
                <div class="resource-library-card-actions">
                  <a :href="item.url" target="_blank" rel="noopener noreferrer">打开网站 <ArrowUpRight :size="13" /></a>
                  <button type="button" :disabled="busyId === item.id || savedIds.includes(item.id) || !user" :title="!user ? '登录后可收藏' : ''" @click="addToMyBookmarks(item)"><Check v-if="savedIds.includes(item.id)" :size="14"/><Plus v-else :size="14"/>{{ savedIds.includes(item.id) ? '已添加' : '添加到我的入口' }}</button>
                </div>
              </article>
              <p v-if="!filteredResources.length" class="resource-library-empty">没有找到相关资源，试试其他关键词。</p>
            </div>
          </div>
          <p v-if="feedback" class="resource-library-feedback" role="status">{{ feedback }}</p>
          <p v-if="error" class="resource-library-error" role="alert">{{ error }}</p>
          <footer class="resource-library-footer"><span>公共目录不会自动写入你的账户</span><span>收藏后默认为私人</span></footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.resource-library-backdrop{position:fixed;inset:0;z-index:3200;display:flex;justify-content:flex-end;background:rgba(5,9,20,.58);backdrop-filter:blur(10px)}
.resource-library-drawer{width:min(780px,100%);height:100%;display:flex;flex-direction:column;overflow:hidden;background:var(--panel,#171f33);color:var(--text,#eef2ff);border-left:1px solid var(--line,rgba(255,255,255,.12));box-shadow:-24px 0 80px rgba(0,0,0,.28)}
.resource-library-header{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding:25px 28px 20px;border-bottom:1px solid var(--line,rgba(255,255,255,.1))}.resource-library-brand{display:flex;gap:14px;align-items:center;min-width:0}.resource-library-mark{width:44px;height:44px;display:grid;place-items:center;border-radius:15px;background:linear-gradient(135deg,rgba(119,151,255,.24),rgba(93,206,210,.16));color:var(--accent,#93a8ff)}.resource-library-header h2{margin:3px 0 4px;font-size:21px;letter-spacing:-.03em}.resource-library-header p{margin:0;color:var(--muted,#a4aec4);font-size:12px}.resource-library-search{display:flex;align-items:center;gap:10px;margin:18px 28px 14px;padding:12px 14px;border:1px solid var(--line,rgba(255,255,255,.12));border-radius:13px;background:var(--soft,rgba(255,255,255,.045));color:var(--muted,#a4aec4)}.resource-library-search input{width:100%;min-width:0;border:0;outline:0;background:transparent;color:var(--text,#eef2ff);font:inherit;font-size:13px}.resource-library-layout{display:grid;grid-template-columns:160px minmax(0,1fr);gap:18px;min-height:0;flex:1;padding:0 28px 18px}.resource-library-categories{display:flex;flex-direction:column;gap:5px;align-self:start;position:sticky;top:0}.resource-library-categories button{border:0;border-radius:10px;padding:10px 11px;text-align:left;background:transparent;color:var(--muted,#a4aec4);font-size:12px;cursor:pointer}.resource-library-categories button:hover,.resource-library-categories button.active{background:var(--accent-soft,rgba(125,145,255,.12));color:var(--text,#eef2ff)}.resource-library-results{min-width:0;overflow:auto;padding:0 4px 12px 0}.resource-library-results-head{display:flex;justify-content:space-between;align-items:center;margin:3px 0 12px}.resource-library-results-head strong{font-size:13px}.resource-library-results-head span{color:var(--muted,#a4aec4);font-size:11px}.resource-library-card{padding:15px;margin-bottom:10px;border:1px solid var(--line,rgba(255,255,255,.1));border-radius:16px;background:linear-gradient(145deg,var(--soft,rgba(255,255,255,.035)),transparent);transition:transform .18s,border-color .18s}.resource-library-card:hover{transform:translateY(-2px);border-color:var(--accent,#879bfa)}.resource-library-card-top{display:flex;justify-content:space-between;align-items:center}.resource-library-icon{width:36px;height:36px;display:grid;place-items:center;border-radius:12px;background:var(--accent-soft,rgba(125,145,255,.12));font-size:19px}.resource-library-category{font-size:10px;color:var(--muted,#a4aec4)}.resource-library-card h3{margin:10px 0 5px;font-size:14px}.resource-library-card p{margin:0;min-height:32px;color:var(--muted,#a4aec4);font-size:11px;line-height:1.55}.resource-library-card-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:13px}.resource-library-card-actions a,.resource-library-card-actions button{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:650}.resource-library-card-actions a{color:var(--accent,#9aaaff);text-decoration:none}.resource-library-card-actions button{border:1px solid var(--line,rgba(255,255,255,.14));border-radius:9px;padding:7px 9px;background:var(--soft,rgba(255,255,255,.04));color:var(--text,#eef2ff);cursor:pointer}.resource-library-card-actions button:disabled{opacity:.55;cursor:not-allowed}.resource-library-empty{padding:45px 12px;text-align:center;color:var(--muted,#a4aec4);font-size:12px}.resource-library-feedback,.resource-library-error{margin:0 28px 10px;font-size:11px}.resource-library-feedback{color:#63d6ad}.resource-library-error{color:#ff929b}.resource-library-footer{display:flex;justify-content:space-between;gap:12px;padding:13px 28px;border-top:1px solid var(--line,rgba(255,255,255,.1));color:var(--muted,#a4aec4);font-size:10px}
.resource-library-enter-active,.resource-library-leave-active{transition:opacity .18s}.resource-library-enter-active .resource-library-drawer,.resource-library-leave-active .resource-library-drawer{transition:transform .22s}.resource-library-enter-from,.resource-library-leave-to{opacity:0}.resource-library-enter-from .resource-library-drawer,.resource-library-leave-to .resource-library-drawer{transform:translateX(25px)}
@media(max-width:640px){.resource-library-header{padding:18px 16px 15px}.resource-library-search{margin:13px 16px 11px}.resource-library-layout{grid-template-columns:1fr;gap:10px;padding:0 16px 12px}.resource-library-categories{position:static;flex-direction:row;overflow-x:auto;padding-bottom:4px}.resource-library-categories button{white-space:nowrap;padding:8px 10px}.resource-library-results{padding-right:0}.resource-library-footer{padding:12px 16px}.resource-library-card{padding:13px}.resource-library-card p{min-height:0}}
</style>
