<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch, type Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { BookOpen, ChevronDown, Home, LayoutDashboard, LogIn, LogOut, Search, Settings, UserRound } from '@lucide/vue'
import AlaxeeLogo from './components/AlaxeeLogo.vue'
import ObservatoryArtwork from './components/ObservatoryArtwork.vue'
import AtelierArtwork from './components/AtelierArtwork.vue'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { useAuth } from './stores/auth'
import { applyAccent, applyTheme, applyVisualPreferences, preloadWallpaperImage, type ThemePreference } from './lib/theme'
import { readWorkspacePreferences, recordRecentBookmark, writeWorkspacePreferences } from './lib/workspace-preferences'
import { getAvatarStoragePath, isAvatarStorageReference } from './lib/avatar-utils.mjs'
import { readVisualPreferences, VISUAL_STORAGE_KEY_GUEST } from './lib/visual-preferences.mjs'
import { getWallpaperStoragePath, isWallpaperStorageReference } from './lib/wallpaper-utils.mjs'
import { invalidateUserSettings, loadUserSettings } from './lib/user-settings'
import { getCachedStorageSignedUrl } from './lib/storage-media'

const route = useRoute()
const router = useRouter()
const { user, isLoggedIn, signOut, ready } = useAuth()
const accountMenuOpen = ref(false)
const accountName = ref('')
const accountAvatar = ref('')
const accountMenuRef = ref<HTMLElement | null>(null)
const showNav = computed(() => route.path !== '/login' && route.path !== '/register' && route.path !== '/reset-password')

let appStartupSequence = 0
let appStartupReady = false
let appStartupUserId: string | undefined
let appStartupIdentityInitialized = false

const commandPaletteComponent = shallowRef<Component | null>(null)
const quickActionModalComponent = shallowRef<Component | null>(null)
const resourceLibraryDrawerComponent = shallowRef<Component | null>(null)

function createDeferredComponentLoader(
  loadComponent: () => Promise<Component>,
  setComponent: (component: Component) => void,
) {
  let ready = false
  let loading: Promise<void> | null = null

  return {
    isReady: () => ready,
    load() {
      if (ready) return Promise.resolve()
      if (!loading) {
        loading = loadComponent()
          .then(async (component) => {
            setComponent(component)
            await nextTick()
            ready = true
          })
          .catch((error) => {
            loading = null
            throw error
          })
      }
      return loading
    },
  }
}

const commandPaletteLoader = createDeferredComponentLoader(
  () => import('./components/CommandPalette.vue').then(({ default: component }) => component),
  (component) => { commandPaletteComponent.value = component },
)
const quickActionModalLoader = createDeferredComponentLoader(
  () => import('./components/QuickActionModal.vue').then(({ default: component }) => component),
  (component) => { quickActionModalComponent.value = component },
)
const resourceLibraryDrawerLoader = createDeferredComponentLoader(
  () => import('./components/ResourceLibraryDrawer.vue').then(({ default: component }) => component),
  (component) => { resourceLibraryDrawerComponent.value = component },
)

function replayDeferredEventAfterLoad(loader: ReturnType<typeof createDeferredComponentLoader>, eventName: string, detail?: unknown) {
  if (loader.isReady()) return
  void loader.load()
    .then(() => {
      window.dispatchEvent(detail === undefined
        ? new Event(eventName)
        : new CustomEvent(eventName, { detail }))
    })
    .catch((error) => console.error(`Could not load deferred overlay for ${eventName}:`, error))
}

function onCommandPaletteRequested() {
  replayDeferredEventAfterLoad(commandPaletteLoader, 'alaxee:open-command-palette')
}

function onQuickActionRequested(event: Event) {
  const detail = (event as CustomEvent<{ kind?: string }>).detail
  if (detail?.kind !== 'bookmark' && detail?.kind !== 'todo' && detail?.kind !== 'note') return
  replayDeferredEventAfterLoad(quickActionModalLoader, 'alaxee:quick-action', detail)
}

function onResourceLibraryRequested() {
  replayDeferredEventAfterLoad(resourceLibraryDrawerLoader, 'alaxee:open-resource-library')
}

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
    else invalidateUserSettings(userId)
  }).catch((error) => console.warn('Could not save recent bookmark:', error))
}

function onStartupInteraction() {
  // Only Home startup interactions should suppress the Home search autofocus.
  // Typing or clicking through the login route must not poison the next Home visit.
  if (route.path !== '/') return
  document.documentElement.dataset.appStartupInteracted = 'true'
}

watch(() => route.path, (path) => {
  if (path !== '/') {
    const root = document.documentElement
    delete root.dataset.appStartupInteracted
    delete root.dataset.homeSearchStartupFocusUsed
    appStartupSequence += 1
    appStartupReady = false
    appStartupIdentityInitialized = false
    root.dataset.appStartupReady = 'false'
  }
}, { immediate: true, flush: 'sync' })

window.addEventListener('pointerdown', onStartupInteraction, true)
window.addEventListener('keydown', onStartupInteraction, true)

onMounted(() => {
  window.addEventListener('alaxee:bookmark-visited', onBookmarkVisited)
  window.addEventListener('pointerdown', onGlobalPointerDown)
  window.addEventListener('keydown', onGlobalKeydown)
  window.addEventListener('alaxee:open-command-palette', onCommandPaletteRequested)
  window.addEventListener('alaxee:quick-action', onQuickActionRequested)
  window.addEventListener('alaxee:open-resource-library', onResourceLibraryRequested)
  window.addEventListener('alaxee:profile-updated', onProfileUpdated)
  window.addEventListener('alaxee:visual-preferences-updated', onVisualPreferencesUpdated)
})
onUnmounted(() => {
  window.removeEventListener('alaxee:bookmark-visited', onBookmarkVisited)
  window.removeEventListener('pointerdown', onStartupInteraction, true)
  window.removeEventListener('keydown', onStartupInteraction, true)
  window.removeEventListener('pointerdown', onGlobalPointerDown)
  window.removeEventListener('keydown', onGlobalKeydown)
  window.removeEventListener('alaxee:open-command-palette', onCommandPaletteRequested)
  window.removeEventListener('alaxee:quick-action', onQuickActionRequested)
  window.removeEventListener('alaxee:open-resource-library', onResourceLibraryRequested)
  window.removeEventListener('alaxee:profile-updated', onProfileUpdated)
  window.removeEventListener('alaxee:visual-preferences-updated', onVisualPreferencesUpdated)
})


let appearanceLoadSequence = 0
let appearanceLoaded = false
let appearanceUserId: string | undefined
let latestAppearanceLoad: Promise<void> = Promise.resolve()

function onAppearanceLoadSuperseded() {
  // Settings owns its own initial read; don't let an older shell request overwrite
  // a live preview after the settings page has loaded.
  appearanceLoadSequence += 1
}

window.addEventListener('alaxee:appearance-load-superseded', onAppearanceLoadSuperseded)
onUnmounted(() => window.removeEventListener('alaxee:appearance-load-superseded', onAppearanceLoadSuperseded))

async function loadAppearance(userId: string | undefined) {
  const sequence = ++appearanceLoadSequence
  if (!userId) {
    appearanceLoaded = true
    appearanceUserId = undefined
    applyTheme((localStorage.getItem('alaxee-theme:guest') as ThemePreference | null) || 'dark')
    applyAccent(localStorage.getItem('alaxee-accent:guest') || '#7c9cff')
    try {
      const guestVisual = JSON.parse(localStorage.getItem(VISUAL_STORAGE_KEY_GUEST) || '{}')
      applyVisualPreferences(readVisualPreferences({ visual: guestVisual }))
    } catch {
      applyVisualPreferences(readVisualPreferences(null))
    }
    return
  }

  const previousUserId = appearanceUserId
  const accountChanged = appearanceLoaded && previousUserId !== userId
  appearanceLoaded = true
  appearanceUserId = userId

  const { data, error } = await loadUserSettings(userId)
  if (error) console.warn('Could not load appearance preferences:', error.message)
  if (sequence !== appearanceLoadSequence || user.value?.id !== userId) return

  applyTheme((data?.theme as ThemePreference | undefined) || 'dark')
  applyAccent(data?.accent || '#7c9cff')
  const visual = readVisualPreferences(data?.layout)

  if (!isWallpaperStorageReference(visual.wallpaperRef)) {
    applyVisualPreferences(visual, null)
    return
  }

  // Do not clear a working wallpaper just because a signed URL is being renewed.
  // Only clear immediately when moving directly from one authenticated account to another.
  if (accountChanged) applyVisualPreferences(visual, null)
  else applyVisualPreferences(visual, undefined, true)

  const path = getWallpaperStoragePath(visual.wallpaperRef)
  if (!path) {
    if (accountChanged) applyVisualPreferences(visual, null)
    return
  }

  let candidateUrl = ''
  try {
    candidateUrl = await getCachedStorageSignedUrl('wallpapers', userId, path, 86_400)
  } catch (error) {
    console.warn('Could not load private wallpaper:', error)
  }
  const wallpaperLoaded = candidateUrl ? await preloadWallpaperImage(candidateUrl) : false

  if (sequence !== appearanceLoadSequence || user.value?.id !== userId) return
  if (wallpaperLoaded) {
    applyVisualPreferences(visual, candidateUrl)
  } else if (accountChanged) {
    // The previous account's private image was already removed; keep the themed
    // ambient backdrop rather than exposing stale content or a broken image.
    applyVisualPreferences(visual, null)
  }
}
watch(() => [user.value?.id, route.path] as const, ([userId, path]) => {
  // Apply local appearance immediately; authenticated preferences replace it
  // after session restoration. Track this read so Home focus waits for wallpaper.
  if (path !== '/settings') {
    latestAppearanceLoad = loadAppearance(userId).catch((error) => {
      console.warn('Could not finish loading app appearance:', error)
    })
  }
}, { immediate: true })

function onVisualPreferencesUpdated() {
  // Settings applies its saved values immediately; it should not trigger a
  // second signed-URL request while the editor is still mounted.
  if (route.path !== '/settings') void loadAppearance(user.value?.id)
}

async function refreshAccountProfile() {
  const userId = user.value?.id
  accountName.value = ''
  accountAvatar.value = ''
  if (!userId) return
  const { data, error } = await supabase.from('profiles').select('display_name,avatar_url').eq('user_id', userId).maybeSingle()
  if (error) console.warn('Could not load account profile:', error.message)
  if (user.value?.id !== userId) return
  accountName.value = data?.display_name?.trim() || user.value?.email?.split('@')[0] || '我的账户'
  const storedAvatar = data?.avatar_url || ''
  if (isAvatarStorageReference(storedAvatar)) {
    const path = getAvatarStoragePath(storedAvatar)
    if (path) {
      try {
        const url = await getCachedStorageSignedUrl('avatars', userId, path, 86_400)
        if (user.value?.id === userId) accountAvatar.value = url
      } catch (error) {
        console.warn('Could not load account avatar:', error)
      }
    }
  } else {
    accountAvatar.value = storedAvatar
  }
}

let accountProfileLoad: Promise<void> = Promise.resolve()

watch(() => [ready.value, user.value?.id] as const, ([isReady]) => {
  if (!isReady) return
  accountMenuOpen.value = false
  accountProfileLoad = refreshAccountProfile()
}, { immediate: true })

watch(() => [ready.value, user.value?.id, route.path] as const,
  async ([isReady, userId, path]) => {
    if (!isReady || path !== '/') return
    if (
      appStartupReady
      && appStartupIdentityInitialized
      && appStartupUserId === userId
    ) return

    const sequence = ++appStartupSequence
    const root = document.documentElement
    appStartupReady = false
    appStartupUserId = userId
    appStartupIdentityInitialized = true
    delete root.dataset.homeSearchStartupFocusUsed
    root.dataset.appStartupReady = 'false'

    await Promise.allSettled([latestAppearanceLoad, accountProfileLoad])

    if (
      sequence !== appStartupSequence
      || !ready.value
      || user.value?.id !== userId
      || route.path !== '/'
    ) return

    appStartupReady = true
    root.dataset.appStartupReady = 'true'
    window.dispatchEvent(new Event('alaxee:app-startup-ready'))
  },
  { immediate: true },
)

function onProfileUpdated() {
  void refreshAccountProfile()
}

function onGlobalPointerDown(event: PointerEvent) {
  const target = event.target
  if (target instanceof Node && !accountMenuRef.value?.contains(target)) accountMenuOpen.value = false
}

function onGlobalKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !commandPaletteLoader.isReady()) {
    event.preventDefault()
    window.dispatchEvent(new Event('alaxee:open-command-palette'))
  }
  if (event.key === 'Escape') accountMenuOpen.value = false
}

function openCommandPalette() {
  window.dispatchEvent(new Event('alaxee:open-command-palette'))
}

function openResourceLibrary() {
  window.dispatchEvent(new Event('alaxee:open-resource-library'))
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
  <div class="ambient-backdrop" aria-hidden="true"><ObservatoryArtwork /><AtelierArtwork /></div>
  <div class="app-shell" :class="{ 'app-shell-home': route.path === '/' }">
    <header v-if="showNav" class="topbar">
      <RouterLink to="/" class="brand-lockup">
        <AlaxeeLogo />
      </RouterLink>
      <nav class="top-nav">
        <RouterLink to="/" class="nav-link"><Home :size="16" /> <span>开始</span></RouterLink>
        <button class="nav-link nav-action" type="button" @click="openResourceLibrary"><BookOpen :size="16" /> <span>资源库</span></button>
        <RouterLink v-if="isLoggedIn" to="/workspace" class="nav-link"><LayoutDashboard :size="16" /> <span>工作台</span></RouterLink>
        <RouterLink v-if="isLoggedIn" to="/settings" class="nav-link"><Settings :size="16" /> <span>设置</span></RouterLink>
      </nav>
      <div class="account-area">
        <button class="command-launcher" type="button" :disabled="!ready" @click="openCommandPalette" aria-label="打开全局搜索"><Search :size=15 /><span>搜索或操作</span><kbd>Ctrl K</kbd></button>
        <span v-if="!ready" class="auth-status" role="status">正在恢复会话…</span>
        <div v-else-if="isLoggedIn" ref="accountMenuRef" class="account-menu-wrap">
          <button class="account-trigger" type="button" :aria-expanded="accountMenuOpen" aria-haspopup="menu" @click="accountMenuOpen = !accountMenuOpen">
            <img v-if="accountAvatar" class="account-avatar-image" :src="accountAvatar" alt="" />
            <span v-else class="account-avatar-fallback"><UserRound :size="16" /></span>
            <span class="account-trigger-copy"><strong>{{ accountName || '我的账户' }}</strong><small>{{ user?.email }}</small></span>
            <ChevronDown :size="14" class="account-chevron" />
          </button>
          <Transition name="account-menu">
            <div v-if="accountMenuOpen" class="account-popover" role="menu">
              <div class="account-popover-head">
                <strong>{{ accountName || '我的账户' }}</strong>
                <small>{{ user?.email }}</small>
              </div>
              <RouterLink to="/settings" class="account-popover-link" role="menuitem" @click="accountMenuOpen = false"><Settings :size="16" /> 个人资料与设置</RouterLink>
              <RouterLink to="/workspace" class="account-popover-link" role="menuitem" @click="accountMenuOpen = false"><LayoutDashboard :size="16" /> 打开工作台</RouterLink>
              <button class="account-popover-link account-signout" type="button" role="menuitem" @click="handleSignOut"><LogOut :size="16" /> 退出登录</button>
            </div>
          </Transition>
        </div>
        <RouterLink v-else to="/login" class="login-link"><LogIn :size="16" /> 登录</RouterLink>
      </div>
    </header>

    <div v-if="!isSupabaseConfigured" class="setup-banner">
      Supabase 尚未连接：请在本地 `.env.local` 或 Cloudflare Pages 环境变量中设置项目 URL 和 Publishable Key。
    </div>

    <main v-if="!ready && route.meta.requiresAuth" class="main-content app-startup" role="status" aria-live="polite">
      <section class="startup-card glass-panel">
        <span class="eyebrow">ALAXEE START</span>
        <AlaxeeLogo size="large" mark-only />
        <h1>正在恢复你的工作空间</h1>
        <p>正在安全地连接账户并准备个人设置…</p>
        <div class="startup-progress" aria-hidden="true"><span></span></div>
        <div class="startup-skeleton" aria-hidden="true">
          <i></i><i></i><i></i>
        </div>
      </section>
    </main>
    <main v-else class="main-content">
      <RouterView />
    </main>
    <footer class="footer"><span>ALAXEE START</span><span>YOUR PERSONAL DIGITAL SPACE</span></footer>
    <component v-if="commandPaletteComponent" :is="commandPaletteComponent" />
    <component v-if="quickActionModalComponent" :is="quickActionModalComponent" />
    <component v-if="resourceLibraryDrawerComponent" :is="resourceLibraryDrawerComponent" />
  </div>
</template>

<style scoped>
.nav-action{border:0;background:transparent;font:inherit;cursor:pointer}
.command-launcher:disabled{opacity:.55;cursor:wait}
.auth-status{color:var(--muted);font-size:11px;white-space:nowrap}
.app-startup{display:grid;place-items:center;min-height:min(68vh,680px);padding:28px 0}
.startup-card{width:min(100%,520px);padding:clamp(24px,4vw,36px);border-radius:24px;text-align:center}
.startup-mark{display:grid;place-items:center;width:48px;height:48px;margin:22px auto 16px;border-radius:16px;background:linear-gradient(135deg,#7299fb,#856cde);color:#fff;font-size:27px;font-weight:850;box-shadow:0 9px 28px rgba(104,126,235,.25)}
.startup-card h1{margin:0;font-size:clamp(18px,2vw,22px);letter-spacing:-.035em}
.startup-card p{margin:9px 0 20px;color:var(--muted);font-size:12px}
.startup-progress{height:3px;overflow:hidden;border-radius:99px;background:var(--border)}
.startup-progress span{display:block;width:38%;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--accent),#8b7bea)}
.startup-skeleton{display:grid;gap:8px;margin-top:22px}
.startup-skeleton i{display:block;height:8px;border-radius:99px;background:var(--surface-strong)}
.startup-skeleton i:nth-child(1){width:100%}
.startup-skeleton i:nth-child(2){width:78%}
.startup-skeleton i:nth-child(3){width:54%}
@media(prefers-reduced-motion:reduce){.startup-progress span{width:100%;opacity:.65}}
</style>
