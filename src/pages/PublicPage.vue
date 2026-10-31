<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { ArrowUpRight, Github, Globe2, Mail, Sparkles } from 'lucide-vue-next'
import { useRoute } from 'vue-router'
import { supabase } from '../lib/supabase'

type PublicProfile = { user_id: string; slug: string; display_name: string; bio: string; avatar_url: string | null; public_email: string | null; github_url: string | null; is_enabled: boolean }
type PublicBookmark = { id: string; title: string; url: string; icon: string; category: string }
const route = useRoute()
const profile = ref<PublicProfile | null>(null)
const bookmarks = ref<PublicBookmark[]>([])
const loading = ref(true)
const error = ref('')

async function loadPage() {
  loading.value = true; error.value = ''; profile.value = null; bookmarks.value = []
  const slug = String(route.params.slug || '')
  const { data, error: pageError } = await supabase.from('public_pages').select('user_id,slug,display_name,bio,avatar_url,public_email,github_url,is_enabled').eq('slug', slug).eq('is_enabled', true).maybeSingle()
  if (pageError) { error.value = pageError.message; loading.value = false; return }
  if (!data) { error.value = '这个公开主页不存在，或所有者尚未启用公开访问。'; loading.value = false; return }
  profile.value = data as PublicProfile
  const { data: links, error: linksError } = await supabase.from('bookmarks').select('id,title,url,icon,category').eq('user_id', data.user_id).eq('is_public', true).order('sort_order')
  if (linksError) error.value = linksError.message
  bookmarks.value = (links || []) as PublicBookmark[]
  loading.value = false
}

onMounted(loadPage)
watch(() => route.params.slug, loadPage)
</script>

<template>
  <section class="public-page-view">
    <div v-if="loading" class="loading-state glass-panel">正在加载公开主页…</div>
    <div v-else-if="error" class="not-found glass-panel"><Globe2 :size="32" /><h1>暂时无法访问</h1><p>{{ error }}</p><RouterLink to="/" class="primary-button compact">返回 Alaxee Start</RouterLink></div>
    <template v-else-if="profile">
      <div class="public-profile-card glass-panel">
        <div class="public-avatar">{{ profile.display_name.slice(0, 1).toUpperCase() }}</div>
        <span class="eyebrow">PERSONAL SPACE</span>
        <h1>{{ profile.display_name }}</h1>
        <p>{{ profile.bio || '欢迎来到我的个人空间。' }}</p>
        <div class="public-socials">
          <a v-if="profile.public_email" :href="`mailto:${profile.public_email}`"><Mail :size="16" /> 邮箱</a>
          <a v-if="profile.github_url" :href="profile.github_url" target="_blank" rel="noopener noreferrer"><Github :size="16" /> GitHub</a>
        </div>
      </div>
      <section class="public-bookmarks"><span class="eyebrow">SHARED LINKS</span><h2>公开快捷入口</h2><div v-if="bookmarks.length" class="shortcut-grid"><a v-for="item in bookmarks" :key="item.id" class="shortcut-card glass-panel" :href="item.url" target="_blank" rel="noopener noreferrer"><span class="shortcut-icon">{{ item.icon || '↗' }}</span><span class="shortcut-title">{{ item.title }}</span><ArrowUpRight :size="14" class="shortcut-arrow" /></a></div><p v-else class="empty-state">暂时没有公开的快捷入口。</p></section>
    </template>
    <div class="public-footer"><Sparkles :size="14" /> Powered by Alaxee Start</div>
  </section>
</template>
