<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Home, LayoutDashboard, LogIn, LogOut, Search, Settings, UserRound } from '@lucide/vue'
import CommandPalette from './components/CommandPalette.vue'
import QuickActionModal from './components/QuickActionModal.vue'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { useAuth } from './stores/auth'
import { applyAccent, applyTheme, type ThemePreference } from './lib/theme'
import { readWorkspacePreferences, recordRecentBookmark, writeWorkspacePreferences } from './lib/workspace-preferences'

const route = useRoute()
const router = useRouter()
const { user, isLoggedIn, signOut } = useAuth()
const showNav = computed(() => route.path !== '/login' && route.path !== '/register' && route.path !== '/reset-password')

let bookmarkVisitQueue: Promise<void> = Promise.resolve()

function onBookmarkVisited(event: Event) {
  const detail = (event as CustomEvent<{ id?: string }>).detail
  const bookmarkId = detail?.id?.trim()
  const userId = user.value?.id
  if (!bookmarkId || !userId || !isSupabaseConfigured) return

  bookmarkVisitQueue = bookmarkVisitQueue.then(async () => {
    if (user.value?.id !== userId) return
    const { data, error } = await supabase.from('user_settings').select('layout').eq('user_id', userId).maybeSingle()
    if (error || user.value?.id !== userId) return
    const preferences = recordRecentBookmark(readWorkspacePreferences(data?.layout), bookmarkId)
    const layout = writeWorkspacePreferences(data?.layout, preferences)
    const { error: updateError } = await supabase.from('user_settings').update({ layout }).eq('user_id', userId)
    if (updateError) console.warn('Could not save recent bookmark:', updateError.message)
  }).catch((error) => console.warn('Could not save recent bookmark:', error))
}

onMounted(() => window.addEventListener('alaxee:bookmark-visited', onBookmarkVisited))
onUnmounted(() => window.removeEventListener('alaxee:bookmark-visited', onBookmarkVisited))


watch(() => user.value?.id, async (userId) => {
  if (!userId) {
    applyTheme((localStorage.getItem('alaxee-theme:guest') as ThemePreference | null) || 'dark')
    applyAccent(localStorage.getItem('alaxee-accent:guest') || '#7c9cff')
    return
  }
  const { data, error } = await supabase.from('user_settings').select('theme,accent').eq('user_id', userId).maybeSingle()
  if (error) console.warn('Could not load theme preference:', error.message)
  if (user.value?.id !== userId) return
  applyTheme((data?.theme as ThemePreference | undefined) || 'dark')
  applyAccent(data?.accent || '#7c9cff')
}, { immediate: true })

function openCommandPalette() {
  window.dispatchEvent(new Event('alaxee:open-command-palette'))
}

async function handleSignOut() {
  try {
    await signOut()
    await router.push('/')
  } catch (error) {
    console.error(error)
  }
}
</script>

<template>
  <div class="app-shell">
    <header v-if="showNav" class="topbar">
      <RouterLink to="/" class="brand-lockup">
        <span class="brand-mark">A</span>
        <span class="brand-name">ALAXEE <span>START</span></span>
      </RouterLink>
      <nav class="top-nav">
        <RouterLink to="/" class="nav-link"><Home :size="16" /> <span>开始</span></RouterLink>
        <RouterLink v-if="isLoggedIn" to="/workspace" class="nav-link"><LayoutDashboard :size="16" /> <span>工作台</span></RouterLink>
        <RouterLink v-if="isLoggedIn" to="/settings" class="nav-link"><Settings :size="16" /> <span>设置</span></RouterLink>
      </nav>
      <div class="account-area">
        <button class="command-launcher" type="button" @click="openCommandPalette" aria-label="打开全局搜索"><Search :size=15 /><span>搜索或操作</span><kbd>Ctrl K</kbd></button>
        <template v-if="isLoggedIn">
          <span class="user-chip"><UserRound :size="14" /> {{ user?.email }}</span>
          <button class="icon-button" title="退出登录" @click="handleSignOut"><LogOut :size="17" /></button>
        </template>
        <RouterLink v-else to="/login" class="login-link"><LogIn :size="16" /> 登录</RouterLink>
      </div>
    </header>

    <div v-if="!isSupabaseConfigured" class="setup-banner">
      Supabase 尚未连接：请在本地 `.env.local` 或 Cloudflare Pages 环境变量中设置项目 URL 和 Publishable Key。
    </div>

    <main class="main-content">
      <RouterView />
    </main>
    <footer class="footer"><span>ALAXEE START</span><span>YOUR PERSONAL DIGITAL SPACE</span></footer>
    <CommandPalette />
    <QuickActionModal />
  </div>
</template>
