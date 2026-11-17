<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'
import { resetPointerSurface, updatePointerSurface } from '../../../lib/pointer-surface'
import { RouterLink } from 'vue-router'

type BookmarkItem = {
  id: string
  title: string
  url: string
  icon: string
  category: string
}
type PersonalServiceItem = {
  id: string
  title: string
  domain: string
  url: string
  mark: string
  status: string
  statusTone: 'pending' | 'reserved' | 'external'
}

const props = defineProps<{
  isLoggedIn: boolean
  services: PersonalServiceItem[]
  servicesOverflowCount: number
  items: BookmarkItem[]
  favoriteBookmarkIds: string[]
  recentBookmarkIds: string[]
  favoriteCount: number
  isLoading?: boolean
}>()

const emit = defineEmits<{
  (event: 'visit', bookmarkId: string): void
}>()

</script>

<template>
  <section class="shortcut-section glass-panel shortcut-widget">
    <div v-if="services.length" class="personal-services-block">
      <div class="personal-services-heading">
        <div>
          <span class="eyebrow">ALAXEE NETWORK</span>
          <h3>个人服务</h3>
        </div>
        <div class="personal-services-actions">
          <p>仅自己可见</p>
          <RouterLink v-if="servicesOverflowCount" to="/workspace" class="personal-services-more">
            还有 {{ servicesOverflowCount }} 个 <ArrowUpRight :size="13" />
          </RouterLink>
        </div>
      </div>
      <div class="personal-service-grid">
        <a
          v-for="service in services"
          :key="service.id"
          class="personal-service-card"
          @pointermove="updatePointerSurface"
          @pointerleave="resetPointerSurface"
          :data-service-id="service.id"
          :href="service.url"
          :aria-label="`${service.title}，${service.domain}，${service.status}`"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span class="personal-service-mark" :class="`mark-${service.id}`">{{ service.mark }}</span>
          <span class="personal-service-copy">
            <strong>{{ service.title }}</strong>
            <small>{{ service.domain }}</small>
          </span>
          <span class="personal-service-status" :class="`status-${service.statusTone}`">{{ service.status }}</span>
        </a>
      </div>
    </div>
    <div class="section-heading">
      <div><span class="eyebrow">QUICK ACCESS</span><h3>快捷入口</h3></div>
      <RouterLink v-if="isLoggedIn" to="/workspace" class="subtle-link">管理入口 <ArrowUpRight :size="14" /></RouterLink>
      <RouterLink v-else to="/login" class="subtle-link">登录以保存个人入口 <ArrowUpRight :size="14" /></RouterLink>
    </div>
    <div v-if="isLoading" class="shortcut-grid shortcut-grid-loading" aria-label="正在加载快捷入口" aria-busy="true">
      <span v-for="index in 6" :key="index" class="shortcut-card shortcut-card-skeleton"></span>
    </div>
    <div v-else-if="items.length" class="shortcut-grid">
      <a
        v-for="item in items"
        :key="item.id"
        class="shortcut-card glass-panel"
        :href="item.url"
        target="_blank"
        rel="noopener noreferrer"
        @click="emit('visit', item.id)"
        @pointermove="updatePointerSurface"
        @pointerleave="resetPointerSurface"
      >
        <span class="shortcut-icon">{{ item.icon || '↗' }}</span>
        <span class="shortcut-title">{{ item.title }}</span>
        <span v-if="isLoggedIn && favoriteBookmarkIds.includes(item.id)" class="shortcut-favorite-mark" aria-label="已收藏">★</span>
        <small v-else-if="isLoggedIn && recentBookmarkIds.includes(item.id)" class="shortcut-recent-mark">最近</small>
        <ArrowUpRight :size="14" class="shortcut-arrow" />
      </a>
    </div>
    <p v-if="isLoggedIn && !isLoading && !items.length" class="empty-state">还没有快捷入口，去工作台添加常用网站吧。</p>
    <p v-if="isLoggedIn && !isLoading" class="shortcut-footnote">
      {{ favoriteCount ? `${favoriteCount} 个收藏优先显示` : '在工作台点击星标，可将常用入口固定在前面' }} · 点击入口自动记录最近访问
    </p>
    <p v-else-if="!isLoggedIn" class="empty-state">你的快捷入口还是空的，去工作台添加常用网站吧。</p>
  </section>
</template>


<style scoped>
.shortcut-card-skeleton {
  position: relative;
  min-height: 72px;
  overflow: hidden;
  border: 1px solid var(--border);
  background:
    linear-gradient(110deg, transparent 28%, color-mix(in srgb, var(--surface-strong) 58%, transparent) 48%, transparent 68%),
    color-mix(in srgb, var(--surface) 84%, transparent);
  background-size: 220% 100%, 100% 100%;
  animation: bookmark-loading-shimmer 1.7s ease-in-out infinite;
  pointer-events: none;
}
@keyframes bookmark-loading-shimmer {
  to { background-position: -220% 0, 0 0; }
}
@media (prefers-reduced-motion: reduce) {
  .shortcut-card-skeleton { animation: none; }
}
</style>
