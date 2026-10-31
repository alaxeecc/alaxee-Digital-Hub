import { createRouter, createWebHistory } from 'vue-router'
import { supabase } from './lib/supabase'
import { isSupabaseConfigured } from './lib/supabase'
import HomePage from './pages/HomePage.vue'
import AuthPage from './pages/AuthPage.vue'
import WorkspacePage from './pages/WorkspacePage.vue'
import SettingsPage from './pages/SettingsPage.vue'
import PublicPage from './pages/PublicPage.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: HomePage, meta: { title: 'Start' } },
    { path: '/login', component: AuthPage, meta: { title: '登录' } },
    { path: '/register', component: AuthPage, meta: { title: '创建账户' } },
    { path: '/reset-password', component: AuthPage, meta: { title: '重设密码' } },
    { path: '/workspace', component: WorkspacePage, meta: { requiresAuth: true, title: '工作台' } },
    { path: '/settings', component: SettingsPage, meta: { requiresAuth: true, title: '设置' } },
    { path: '/u/:slug', component: PublicPage, meta: { title: '个人主页' } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior() {
    return { top: 0, behavior: 'smooth' }
  },
})

router.beforeEach(async (to) => {
  if (!to.meta.requiresAuth) return true
  if (!isSupabaseConfigured) return { path: '/', query: { setup: 'supabase' } }
  const { data } = await supabase.auth.getSession()
  if (!data.session) return { path: '/login', query: { next: to.fullPath } }
  return true
})

router.afterEach((to) => {
  document.title = `${String(to.meta.title || 'Start')} · Alaxee Start`
})

export default router
