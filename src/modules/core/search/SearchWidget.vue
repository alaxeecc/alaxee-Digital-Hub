<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { resetPointerSurface, updatePointerSurface } from '../../../lib/pointer-surface'
import { ArrowUpRight, Search } from '@lucide/vue'
import type { SearchProvider } from '../../../lib/database.types'

const props = defineProps<{
  provider: SearchProvider
}>()

const emit = defineEmits<{
  'update:provider': [value: SearchProvider]
}>()

const query = ref('')
const searchInput = ref<HTMLInputElement | null>(null)

let startupFocusResolved = false

function tryFocusAfterStartup() {
  if (startupFocusResolved) return

  const root = document.documentElement
  if (root.dataset.homeSearchStartupFocusUsed === 'true') {
    startupFocusResolved = true
    return
  }
  if (root.dataset.appStartupReady !== 'true' || root.dataset.homeStartupReady !== 'true') return
  if (document.visibilityState !== 'visible' || !document.hasFocus()) return

  // Do not steal focus if the owner interacted while account/Home data loaded.
  if (root.dataset.appStartupInteracted === 'true') {
    startupFocusResolved = true
    return
  }

  const input = searchInput.value
  if (!input?.isConnected) return

  const activeElement = document.activeElement
  if (activeElement !== document.body && activeElement !== root && activeElement !== input) {
    startupFocusResolved = true
    return
  }

  input.focus({ preventScroll: true })
  if (document.activeElement === input) {
    startupFocusResolved = true
    root.dataset.homeSearchStartupFocusUsed = 'true'
  }
}

function onAppStartupReady() {
  startupFocusResolved = false
  tryFocusAfterStartup()
}

function onHomeStartupReady() {
  tryFocusAfterStartup()
}

function onWindowFocus() {
  tryFocusAfterStartup()
}

function onVisibilityChange() {
  if (!document.hidden) tryFocusAfterStartup()
}

onMounted(() => {
  window.addEventListener('alaxee:app-startup-ready', onAppStartupReady)
  window.addEventListener('alaxee:home-startup-ready', onHomeStartupReady)
  window.addEventListener('focus', onWindowFocus)
  document.addEventListener('visibilitychange', onVisibilityChange)
  tryFocusAfterStartup()
})

onUnmounted(() => {
  window.removeEventListener('alaxee:app-startup-ready', onAppStartupReady)
  window.removeEventListener('alaxee:home-startup-ready', onHomeStartupReady)
  window.removeEventListener('focus', onWindowFocus)
  document.removeEventListener('visibilitychange', onVisibilityChange)
})

const searchUrls: Record<SearchProvider, string> = {
  google: 'https://www.google.com/search?q=',
  bing: 'https://www.bing.com/search?q=',
  baidu: 'https://www.baidu.com/s?wd=',
  duckduckgo: 'https://duckduckgo.com/?q=',
}

function submitSearch() {
  const value = query.value.trim()
  if (!value) return

  const looksLikeUrl = /^(https?:\/\/|[\w-]+\.[a-z]{2,})(\/.*)?$/i.test(value)
  const destination = looksLikeUrl
    ? (value.startsWith('http') ? value : `https://${value}`)
    : `${searchUrls[props.provider] || searchUrls.google}${encodeURIComponent(value)}`

  window.open(destination, '_blank', 'noopener,noreferrer')
  query.value = ''
}

function onProviderChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (['google', 'bing', 'baidu', 'duckduckgo'].includes(value)) {
    emit('update:provider', value as SearchProvider)
  }
}
</script>

<template>
  <section class="search-module" aria-labelledby="home-search-heading">
    <div class="search-module-heading">
      <span class="eyebrow">快速到达</span>
      <h2 id="home-search-heading">下一站，去哪里？</h2>
      <p>搜索网页，或输入网址直接访问。</p>
    </div>
    <form class="search-panel glass-panel" @submit.prevent="submitSearch" @pointermove="updatePointerSurface" @pointerleave="resetPointerSurface">
      <span class="search-pointer-aura" aria-hidden="true"></span>
      <Search :size="21" class="search-icon" />
      <input
        ref="searchInput"
        v-model="query"
        placeholder="搜索网页，或直接输入网址…"
        aria-label="搜索网页或输入网址"
      />
      <select
        :value="provider"
        aria-label="搜索引擎"
        @change="onProviderChange"
      >
        <option value="google">Google</option>
        <option value="bing">Bing</option>
        <option value="baidu">百度</option>
        <option value="duckduckgo">DuckDuckGo</option>
      </select>
      <button type="submit" class="search-submit" aria-label="搜索">
        <ArrowUpRight :size="20" />
      </button>
    </form>
  </section>
</template>
