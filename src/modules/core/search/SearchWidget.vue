<script setup lang="ts">
import { ref } from 'vue'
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
  <section class="search-module" aria-labelledby="search-module-title">
    <div class="search-module-heading">
      <div>
        <span class="eyebrow">FIND YOUR NEXT</span>
        <h2 id="search-module-title">从这里出发</h2>
      </div>
      <p>搜索网页，或输入网址直接访问</p>
    </div>
    <form class="search-panel glass-panel" @submit.prevent="submitSearch" @pointermove="updatePointerSurface" @pointerleave="resetPointerSurface">
      <span class="search-pointer-aura" aria-hidden="true"></span>
      <Search :size="21" class="search-icon" />
      <input
        v-model="query"
        placeholder="你想找什么？输入关键词或网址…"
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
