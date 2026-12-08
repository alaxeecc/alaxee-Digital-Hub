<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowUpRight, Plus, Search } from '@lucide/vue'
import { RouterLink } from 'vue-router'
import { resetPointerSurface, updatePointerSurface } from '../../../lib/pointer-surface'

type BookmarkItem = {
  id: string
  title: string
  url: string
  icon: string
  category: string
}
const props = defineProps<{
  isLoggedIn: boolean
  isLoading?: boolean
  items: BookmarkItem[]
  favoriteBookmarkIds: string[]
  recentBookmarkIds: string[]
}>()
const emit = defineEmits<{
  (event: 'visit', bookmarkId: string): void
}>()

const query = ref('')
const activeCategory = ref('全部')
const categories = computed(() => [
  '全部',
  ...new Set(props.items.map((item) => item.category.trim() || '未分类')),
])
const filteredItems = computed(() => {
  const term = query.value.trim().toLocaleLowerCase()
  return props.items.filter((item) => {
    const category = item.category.trim() || '未分类'
    const matchesCategory = activeCategory.value === '全部' || category === activeCategory.value
    const matchesQuery = !term || (item.title + ' ' + item.url + ' ' + category).toLocaleLowerCase().includes(term)
    return matchesCategory && matchesQuery
  })
})
const homePreviewLimit = 4
const previewItems = computed(() => filteredItems.value.slice(0, homePreviewLimit))
watch(categories, (available) => {
  if (!available.includes(activeCategory.value)) activeCategory.value = '全部'
})

function getDomain(value: string) {
  try {
    return new URL(value).hostname.replace(/^www\./i, '')
  } catch {
    return value
  }
}

/**
 * 图标里显示的首字。
 *
 * 优先用域名（chatgpt.com → C，youtube.com → Y），因为域名是稳定的标识；
 * 中文站点退回标题首字。取拉丁字母时统一大写，避免大小写混排看着乱。
 */
function getMonogram(item: { title?: string; url?: string }) {
  const domain = getDomain(item.url || '')
  // 去掉常见前缀与顶级域，避免 getDomain 返回空
  const core = domain.replace(/^(www\.|m\.)/i, '')
  const latin = core.match(/[a-z0-9]/i)
  if (latin) return latin[0].toUpperCase()
  const cjk = (item.title || '').trim().match(/[\u4e00-\u9fa5]/)
  if (cjk) return cjk[0]
  const any = (item.title || '').trim()[0]
  return any ? any.toUpperCase() : '·'
}
</script>

<template>
  <section id="home-bookmarks" class="bookmark-launcher" aria-labelledby="bookmark-launcher-title">
    <header class="bookmark-launcher-heading">
      <div class="bookmark-launcher-intro">
        <span class="eyebrow">常用网站</span>
        <h3 id="bookmark-launcher-title">常用网站</h3>
        <p>把常用网站放在这里，收藏、分组，随时一键直达。</p>
      </div>
      <div class="bookmark-launcher-actions">
        <RouterLink v-if="isLoggedIn" :to="{ path: '/workspace', query: { action: 'add-bookmark' } }" class="bookmark-add-site">
          <Plus :size="15" /> 添加网站
        </RouterLink>
        <RouterLink v-if="isLoggedIn" to="/workspace" class="bookmark-manage-link">
          管理收藏 <ArrowUpRight :size="14" />
        </RouterLink>
        <RouterLink v-else to="/login" class="bookmark-add-site">
          登录后保存网站 <ArrowUpRight :size="14" />
        </RouterLink>
      </div>
    </header>

    <div class="bookmark-launcher-tools">
      <label class="bookmark-launcher-search">
        <Search :size="16" />
        <input v-model="query" type="search" placeholder="搜索你保存的网站…" aria-label="搜索常用网站" />
      </label>
      <nav v-if="!isLoading && items.length && categories.length > 2" class="bookmark-launcher-categories" aria-label="网站分类">
        <button
          v-for="category in categories"
          :key="category"
          type="button"
          :class="{ active: activeCategory === category }"
          @click="activeCategory = category"
        >{{ category }}</button>
      </nav>
    </div>

    <div v-if="isLoading" class="bookmark-launcher-grid bookmark-launcher-loading" aria-label="正在加载网站收藏" aria-busy="true">
      <span v-for="index in 4" :key="index" class="bookmark-launcher-skeleton"></span>
    </div>
    <div v-else-if="filteredItems.length" class="bookmark-launcher-grid">
      <a
        v-for="item in previewItems"
        :key="item.id"
        class="bookmark-launcher-card"
        :href="item.url"
        :title="item.url"
        target="_blank"
        rel="noopener noreferrer"
        @click="emit('visit', item.id)"
        @pointermove="updatePointerSurface"
        @pointerleave="resetPointerSurface"
      >
        <span class="bookmark-launcher-pointer-aura" aria-hidden="true"></span>
        <!-- 桌面图标语言：不使用 emoji/符号（平台上渲染差异极大、也不成体系），
             统一为 kit 的渐变色块 + 站点首字。配色由 CSS 按序号轮转，
             始终取自当前主题的品牌色族。 -->
        <span class="bookmark-launcher-icon" aria-hidden="true">
          <i>{{ getMonogram(item) }}</i>
        </span>
        <span class="bookmark-launcher-copy">
          <strong>{{ item.title }}</strong>
          <small>{{ getDomain(item.url) }}</small>
        </span>
        <span v-if="isLoggedIn && favoriteBookmarkIds.includes(item.id)" class="bookmark-launcher-favorite" aria-label="已收藏">★</span>
        <span v-else-if="isLoggedIn && recentBookmarkIds.includes(item.id)" class="bookmark-launcher-recent">最近</span>
        <ArrowUpRight :size="15" class="bookmark-launcher-arrow" />
      </a>
    </div>
    <div v-else-if="items.length" class="bookmark-launcher-empty">
      <p>没有找到匹配的网站，试试其他关键词或分类。</p>
      <button type="button" @click="query = ''; activeCategory = '全部'">清除筛选</button>
    </div>
    <div v-else class="bookmark-launcher-empty">
      <p>{{ isLoggedIn ? '这里还没有网站。把你每天常用的网站添加进来。' : '登录后即可保存自己的常用网站。' }}</p>
      <RouterLink v-if="isLoggedIn" :to="{ path: '/workspace', query: { action: 'add-bookmark' } }">添加第一个网站 <ArrowUpRight :size="14" /></RouterLink>
    </div>

    <footer v-if="isLoggedIn && items.length" class="bookmark-launcher-footer">
      <span>{{ filteredItems.length > previewItems.length ? `主页显示 ${previewItems.length} 个精选 · 共 ${filteredItems.length} 个匹配` : `已显示全部 ${filteredItems.length} 个匹配网站` }}</span>
      <RouterLink to="/workspace" class="bookmark-launcher-all">查看全部 <ArrowUpRight :size="13" /></RouterLink>
    </footer>
  </section>
</template>
