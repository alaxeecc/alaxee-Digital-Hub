<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'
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
  items: BookmarkItem[]
  favoriteBookmarkIds: string[]
  recentBookmarkIds: string[]
  favoriteCount: number
}>()

const emit = defineEmits<{
  (event: 'visit', bookmarkId: string): void
}>()

function updateCardSpotlight(event: PointerEvent): void {
  // Fine mouse pointers only: do not create a moving light on touch input.
  if (event.pointerType !== 'mouse') return
  const card = event.currentTarget
  if (!(card instanceof HTMLElement)) return

  const bounds = card.getBoundingClientRect()
  card.style.setProperty('--pointer-x', `${event.clientX - bounds.left}px`)
  card.style.setProperty('--pointer-y', `${event.clientY - bounds.top}px`)
}

function resetCardSpotlight(event: PointerEvent): void {
  const card = event.currentTarget
  if (!(card instanceof HTMLElement)) return
  card.style.removeProperty('--pointer-x')
  card.style.removeProperty('--pointer-y')
}
</script>

<template>
  <section class="shortcut-section glass-panel shortcut-widget">
    <div v-if="services.length" class="personal-services-block">
      <div class="personal-services-heading">
        <div>
          <span class="eyebrow">ALAXEE NETWORK</span>
          <h3>个人服务</h3>
        </div>
        <p>只显示当前账户中标记为私人的入口。</p>
      </div>
      <div class="personal-service-grid">
        <a
          v-for="service in services"
          :key="service.id"
          class="personal-service-card"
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
    <div v-if="items.length" class="shortcut-grid">
      <a
        v-for="item in items"
        :key="item.id"
        class="shortcut-card glass-panel"
        :href="item.url"
        target="_blank"
        rel="noopener noreferrer"
        @click="emit('visit', item.id)"
        @pointermove="updateCardSpotlight"
        @pointerleave="resetCardSpotlight"
      >
        <span class="shortcut-icon">{{ item.icon || '↗' }}</span>
        <span class="shortcut-title">{{ item.title }}</span>
        <span v-if="isLoggedIn && favoriteBookmarkIds.includes(item.id)" class="shortcut-favorite-mark" aria-label="已收藏">★</span>
        <small v-else-if="isLoggedIn && recentBookmarkIds.includes(item.id)" class="shortcut-recent-mark">最近</small>
        <ArrowUpRight :size="14" class="shortcut-arrow" />
      </a>
    </div>
    <p v-if="isLoggedIn" class="shortcut-footnote">
      {{ favoriteCount ? `${favoriteCount} 个收藏优先显示` : '在工作台点击星标，可将常用入口固定在前面' }} · 点击入口自动记录最近访问
    </p>
    <p v-else class="empty-state">你的快捷入口还是空的，去工作台添加常用网站吧。</p>
  </section>
</template>
