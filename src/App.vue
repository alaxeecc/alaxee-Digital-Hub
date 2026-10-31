<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Home, LayoutDashboard, LogIn, LogOut, Settings, UserRound } from 'lucide-vue-next'
import { isSupabaseConfigured } from './lib/supabase'
import { useAuth } from './stores/auth'

const route = useRoute()
const router = useRouter()
const { user, isLoggedIn, signOut } = useAuth()
const showNav = computed(() => route.path !== '/login' && route.path !== '/register')

onMounted(() => {
  const savedTheme = localStorage.getItem('alaxee-theme')
  if (savedTheme === 'light') document.documentElement.dataset.theme = 'light'
})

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
  </div>
</template>
