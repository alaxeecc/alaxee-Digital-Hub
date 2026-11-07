import { createRouter, createWebHistory } from 'vue-router'
import { isSupabaseConfigured } from './lib/supabase'
import { useAuth } from './stores/auth'
import HomePage from './pages/HomePage.vue'
const AuthPage = () => import('./pages/AuthPage.vue')
const WorkspacePage = () => import('./pages/WorkspacePage.vue')
const SettingsPage = () => import('./pages/SettingsPage.vue')
const PublicPage = () => import('./pages/PublicPage.vue')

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
  const auth = useAuth()

  if (!to.meta.requiresAuth) {
    // Public pages must render without waiting for Supabase session restore.
    // Auth state will hydrate reactively when initialization completes.
    void auth.initialize()
    return true
  }

  // Private routes remain gated by the completed session restore.
  await auth.initialize()
  if (!isSupabaseConfigured) return { path: '/', query: { setup: 'supabase' } }
  if (!auth.user.value) return { path: '/login', query: { next: to.fullPath } }
  return true
})

router.afterEach((to) => {
  document.title = `${String(to.meta.title || 'Start')} · Alaxee Start`
})

export default router
