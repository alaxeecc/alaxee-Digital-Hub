<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Save, ShieldCheck } from '@lucide/vue'
import { supabase } from '../lib/supabase'
import { useAuth } from '../stores/auth'
import { applyAccent, applyTheme, type ThemePreference } from '../lib/theme'
import type { SearchProvider } from '../lib/database.types'

const { user } = useAuth()
const displayName = ref('')
const avatarUrl = ref('')
const bio = ref('')
const theme = ref<ThemePreference>('dark')
const accent = ref('#7c9cff')
const searchProvider = ref<SearchProvider>('google')
const weatherCity = ref('')
const slug = ref('')
const publicEnabled = ref(false)
const publicEmail = ref('')
const githubUrl = ref('')
const publicOrigin = window.location.origin
const bookmarks = ref<Array<{ id: string; title: string; is_public: boolean }>>([])
const busy = ref(false)
const message = ref('')
const error = ref('')

async function loadSettings() {
  if (!user.value) return
  const [profile, settings, page, links] = await Promise.all([
    supabase.from('profiles').select('display_name,avatar_url,bio').eq('user_id', user.value.id).single(),
    supabase.from('user_settings').select('theme,accent,search_provider,weather_city').eq('user_id', user.value.id).single(),
    supabase.from('public_pages').select('slug,is_enabled,avatar_url,public_email,github_url').eq('user_id', user.value.id).single(),
    supabase.from('bookmarks').select('id,title,is_public').eq('user_id', user.value.id).order('sort_order'),
  ])
  if (profile.data) { displayName.value = profile.data.display_name; avatarUrl.value = profile.data.avatar_url || ''; bio.value = profile.data.bio }
  if (settings.data) { theme.value = settings.data.theme; accent.value = settings.data.accent; searchProvider.value = settings.data.search_provider; weatherCity.value = settings.data.weather_city; applyTheme(theme.value); applyAccent(accent.value) }
  if (page.data) { slug.value = page.data.slug; publicEnabled.value = page.data.is_enabled; publicEmail.value = page.data.public_email || ''; githubUrl.value = page.data.github_url || '' }
  bookmarks.value = links.data || []
  const err = profile.error || settings.error || page.error || links.error
  if (err) error.value = err.message
}

async function saveSettings() {
  if (!user.value) return
  const cleanAvatar = avatarUrl.value.trim() || null
  const cleanEmail = publicEmail.value.trim().toLowerCase() || null
  const cleanGithub = githubUrl.value.trim() || null
  if (cleanAvatar && !/^https:\/\//i.test(cleanAvatar)) { error.value = '头像地址必须以 https:// 开头。'; return }
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) { error.value = '公开邮箱格式不正确。'; return }
  if (cleanGithub && !/^https:\/\/(www\.)?github\.com\/[A-Za-z0-9-]+\/?$/i.test(cleanGithub)) { error.value = 'GitHub 地址请使用 https://github.com/用户名 格式。'; return }

  busy.value = true; message.value = ''; error.value = ''
  try {
    const results = await Promise.all([
      supabase.from('profiles').update({ display_name: displayName.value.trim(), avatar_url: cleanAvatar, bio: bio.value.trim() }).eq('user_id', user.value.id),
      supabase.from('user_settings').update({ theme: theme.value, accent: accent.value, search_provider: searchProvider.value, weather_city: weatherCity.value.trim() }).eq('user_id', user.value.id),
      supabase.from('public_pages').update({ is_enabled: publicEnabled.value, display_name: displayName.value.trim(), bio: bio.value.trim(), avatar_url: cleanAvatar, public_email: cleanEmail, github_url: cleanGithub }).eq('user_id', user.value.id),
    ])
    const failed = results.find((result) => result.error)
    if (failed?.error) throw failed.error
    applyTheme(theme.value)
    applyAccent(accent.value)
    localStorage.setItem(`alaxee-theme:${user.value.id}`, theme.value)
    message.value = '设置已保存。'
  } catch (err) { error.value = err instanceof Error ? err.message : '保存失败。部分设置可能已经写入，请重新加载检查。' }
  finally { busy.value = false }
}

async function toggleBookmarkPublic(bookmark: { id: string; is_public: boolean }) {
  const next = !bookmark.is_public
  const { error: updateError } = await supabase.from('bookmarks').update({ is_public: next }).eq('id', bookmark.id)
  if (updateError) error.value = updateError.message
  else bookmark.is_public = next
}

onMounted(loadSettings)
</script>

<template>
  <section class="settings-view">
    <div class="page-heading"><div><span class="eyebrow">PREFERENCES</span><h1>设置</h1><p>管理你的个人体验，以及你主动选择公开的信息。</p></div><ShieldCheck :size="28" class="muted-icon" /></div>
    <p v-if="message" class="form-success">{{ message }}</p><p v-if="error" class="form-error">{{ error }}</p>
    <div class="settings-grid">
      <section class="content-card glass-panel"><span class="eyebrow">PERSONAL PROFILE</span><h2>个人资料</h2>
        <label class="field-label">显示名称<input v-model="displayName" class="text-input" maxlength="60" /></label>
        <label class="field-label">头像图片 URL<input v-model="avatarUrl" class="text-input" type="url" placeholder="https://example.com/avatar.webp" /></label>
        <label class="field-label">个人简介<textarea v-model="bio" class="text-input" rows="3" maxlength="240"></textarea></label>
      </section>
      <section class="content-card glass-panel"><span class="eyebrow">APPEARANCE</span><h2>外观与体验</h2>
        <label class="field-label">主题<select v-model="theme" class="text-input"><option value="dark">深色</option><option value="light">浅色</option><option value="system">跟随系统</option></select></label>
        <label class="field-label">强调色<input v-model="accent" class="text-input color-input" type="color" /></label>
        <label class="field-label">搜索引擎<select v-model="searchProvider" class="text-input"><option value="google">Google</option><option value="bing">Bing</option><option value="baidu">百度</option><option value="duckduckgo">DuckDuckGo</option></select></label>
        <label class="field-label">天气城市<input v-model="weatherCity" class="text-input" placeholder="例如 Shanghai" /></label>
      </section>
      <section class="content-card glass-panel public-settings"><span class="eyebrow">PUBLIC PROFILE</span><h2>公开主页</h2>
        <label class="switch-row"><span><strong>启用公开主页</strong><small>关闭时，访客无法查看你的个人主页。</small></span><input v-model="publicEnabled" type="checkbox" /></label>
        <div class="public-url">{{ publicOrigin }}/u/{{ slug }}</div>
        <label class="field-label">公开邮箱（可选）<input v-model="publicEmail" class="text-input" type="email" placeholder="留空则不公开" /></label>
        <label class="field-label">GitHub 地址（可选）<input v-model="githubUrl" class="text-input" type="url" placeholder="https://github.com/username" /></label>
        <p class="small-muted">只有启用公开主页后，这里的头像、邮箱和 GitHub 地址才可被访客读取。登录邮箱和密码不会公开。</p>
      </section>
      <section class="content-card glass-panel"><span class="eyebrow">BOOKMARK PRIVACY</span><h2>快捷入口公开权限</h2>
        <p class="small-muted">只有启用公开主页且单独标记为公开的入口，才会出现在你的公开主页。</p>
        <div v-if="bookmarks.length" class="managed-list"><label v-for="bookmark in bookmarks" :key="bookmark.id" class="managed-item"><span class="managed-main"><strong>{{ bookmark.title }}</strong></span><span class="visibility-tag" :class="bookmark.is_public ? 'public' : 'private'">{{ bookmark.is_public ? '公开' : '私人' }}</span><input type="checkbox" :checked="bookmark.is_public" @change="toggleBookmarkPublic(bookmark)" /></label></div>
        <p v-else class="empty-state">添加快捷入口后，可以在这里逐个设置公开权限。</p>
      </section>
    </div>
    <div class="settings-actions"><button class="primary-button" :disabled="busy" @click="saveSettings"><Save :size="17" /> {{ busy ? '保存中…' : '保存设置' }}</button></div>
  </section>
</template>
