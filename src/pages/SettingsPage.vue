<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Download, Save, ShieldCheck, Upload, X } from '@lucide/vue'
import { supabase } from '../lib/supabase'
import { updateUserSettings } from '../lib/user-settings'
import { getCachedStorageSignedUrl } from '../lib/storage-media'
import { useAuth } from '../stores/auth'
import { applyAccent, applyTheme, applyVisualPreferences, fromStoredTheme, preloadWallpaperImage, toDatabaseTheme, type ThemePreference } from '../lib/theme'
import { readAxTheme, THEME_PRESETS, writeAxTheme } from '../lib/theme-preference.mjs'
import type { Database, Json, SearchProvider } from '../lib/database.types'
import { buildRestorePlan, createBackupDocument, validateBackupDocument, type ValidBackup } from '../lib/backup-utils.mjs'
import { avatarDataUrlToBlob, createAvatarStorageReference, getAvatarFileError, getAvatarStoragePath, isAllowedAvatarValue, isAvatarStorageReference, MAX_AVATAR_DATA_URL_LENGTH } from '../lib/avatar-utils.mjs'
import { createDefaultVisualPreferences, readVisualPreferences, writeVisualPreferences, VISUAL_PRESETS, type VisualPreferences } from '../lib/visual-preferences.mjs'
import AccountSecurityPanel from '../components/AccountSecurityPanel.vue'
import { createWallpaperStorageReference, getWallpaperDimensions, getWallpaperFileError, isWallpaperPixelCountSafe, getWallpaperStoragePath, isWallpaperStorageReference, MAX_WALLPAPER_OUTPUT_SIZE } from '../lib/wallpaper-utils.mjs'

const { user } = useAuth()
const displayName = ref('')
const avatarUrl = ref('')
const avatarStoredValue = ref<string | null>(null)
const avatarChangeIntent = ref<'unchanged' | 'selected' | 'removed'>('unchanged')
const avatarFileInput = ref<HTMLInputElement | null>(null)
const avatarUploadMessage = ref('')
const avatarUploadBusy = ref(false)
const bio = ref('')
const theme = ref<ThemePreference>('xi')
const accent = ref('#C8548B')
const searchProvider = ref<SearchProvider>('google')
const weatherCity = ref('')
const visualPreferences = ref<VisualPreferences>(createDefaultVisualPreferences())
const wallpaperPreviewUrl = ref('')
const wallpaperFileInput = ref<HTMLInputElement | null>(null)
const wallpaperBlob = ref<Blob | null>(null)
const wallpaperBusy = ref(false)
const wallpaperMessage = ref('')
const wallpaperIntent = ref<'unchanged' | 'selected' | 'removed'>('unchanged')
const slug = ref('')
const publicEnabled = ref(false)
const publicEmail = ref('')
const githubUrl = ref('')
const publicOrigin = window.location.origin
const bookmarks = ref<Array<{ id: string; title: string; is_public: boolean }>>([])
const busy = ref(false)
const settingsLoaded = ref(false)
const message = ref('')
const error = ref('')
const backupBusy = ref(false)
const backupMessage = ref('')
const backupError = ref('')
const backupFileInput = ref<HTMLInputElement | null>(null)
const backupDraft = ref<ValidBackup | null>(null)
const backupFileName = ref('')
const MAX_BACKUP_FILE_SIZE = 5 * 1024 * 1024

type SettingsSectionId = 'security' | 'profile' | 'appearance' | 'search' | 'privacy' | 'backup'

const settingsNavigation: Array<{ id: SettingsSectionId; title: string; description: string }> = [
  { id: 'security', title: '账户与安全', description: '登录方式与身份绑定' },
  { id: 'profile', title: '个人资料', description: '头像、名称与简介' },
  { id: 'appearance', title: '外观与壁纸', description: '主题、材质与动态效果' },
  { id: 'search', title: '搜索与天气', description: '搜索引擎与默认城市' },
  { id: 'privacy', title: '公开与权限', description: '主页可见性与入口权限' },
  { id: 'backup', title: '数据备份', description: '导出与恢复个人数据' },
]
const activeSettingsSection = ref<SettingsSectionId>('profile')
const activeVisualPresets = VISUAL_PRESETS
const themePresets = THEME_PRESETS

function selectTheme(next: ThemePreference) {
  theme.value = next
  applyTheme(next)
}

function openAvatarPicker() {
  avatarFileInput.value?.click()
}

async function handleAvatarFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  avatarUploadMessage.value = ''
  if (!file) return
  const fileError = getAvatarFileError(file)
  if (fileError) {
    error.value = fileError
    return
  }

  avatarUploadBusy.value = true
  error.value = ''
  try {
    const bitmap = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    const size = 384
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    if (!context) throw new Error('浏览器无法处理这张图片，请换一张图片试试。')
    const scale = Math.max(size / bitmap.width, size / bitmap.height)
    const width = bitmap.width * scale
    const height = bitmap.height * scale
    context.drawImage(bitmap, (size - width) / 2, (size - height) / 2, width, height)
    bitmap.close()

    let dataUrl = canvas.toDataURL('image/webp', 0.82)
    if (dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) dataUrl = canvas.toDataURL('image/webp', 0.68)
    if (!/^data:image\/(?:webp|png|jpeg);base64,/i.test(dataUrl)) {
      throw new Error('图片压缩失败，请换一张 JPG、PNG 或 WebP 图片。')
    }
    if (dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) {
      throw new Error('压缩后的头像仍然过大，请换一张更简单的图片。')
    }
    avatarUrl.value = dataUrl
    avatarChangeIntent.value = 'selected'
    avatarUploadMessage.value = '头像已处理成 384 × 384 的小图。点击页面底部的“保存设置”后才会上传并生效。'
  } catch (err) {
    error.value = err instanceof Error ? err.message : '头像处理失败，请重试。'
  } finally {
    avatarUploadBusy.value = false
  }
}

function removeAvatar() {
  avatarUrl.value = ''
  avatarChangeIntent.value = 'removed'
  avatarUploadMessage.value = '已移除头像。点击页面底部的“保存设置”后生效。'
}

function openWallpaperPicker() {
  wallpaperFileInput.value?.click()
}

function canvasToWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('图片压缩失败，请更换一张图片。')), 'image/webp', quality)
  })
}

async function handleWallpaperFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  wallpaperMessage.value = ''
  if (!file) return
  const fileError = getWallpaperFileError(file)
  if (fileError) { error.value = fileError; return }

  wallpaperBusy.value = true
  error.value = ''
  try {
    const bitmap = await createImageBitmap(file)
    if (!isWallpaperPixelCountSafe(bitmap.width, bitmap.height)) {
      bitmap.close()
      throw new Error('图片分辨率过高（超过 8000 万像素），请先缩小图片后再试。')
    }
    const dimensions = getWallpaperDimensions(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = dimensions.width
    canvas.height = dimensions.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('浏览器无法处理这张图片。')
    context.drawImage(bitmap, 0, 0, dimensions.width, dimensions.height)
    bitmap.close()

    let blob = await canvasToWebp(canvas, 0.84)
    if (blob.type !== 'image/webp') throw new Error('当前浏览器无法生成 WebP 图片，请更新浏览器后重试。')
    if (blob.size > MAX_WALLPAPER_OUTPUT_SIZE) blob = await canvasToWebp(canvas, 0.72)
    if (blob.size > MAX_WALLPAPER_OUTPUT_SIZE) {
      const smaller = document.createElement('canvas')
      smaller.width = Math.round(dimensions.width * 0.78)
      smaller.height = Math.round(dimensions.height * 0.78)
      const smallerContext = smaller.getContext('2d')
      if (!smallerContext) throw new Error('无法缩小图片尺寸。')
      smallerContext.drawImage(canvas, 0, 0, smaller.width, smaller.height)
      blob = await canvasToWebp(smaller, 0.68)
    }
    if (blob.type !== 'image/webp') throw new Error('当前浏览器无法生成 WebP 图片，请更新浏览器后重试。')
    if (blob.size > MAX_WALLPAPER_OUTPUT_SIZE) throw new Error('压缩后的壁纸仍超过 2 MB，请更换图片。')

    if (wallpaperPreviewUrl.value.startsWith('blob:')) URL.revokeObjectURL(wallpaperPreviewUrl.value)
    wallpaperBlob.value = blob
    wallpaperPreviewUrl.value = URL.createObjectURL(blob)
    wallpaperIntent.value = 'selected'
    wallpaperMessage.value = `已处理为 ${dimensions.width} × ${dimensions.height} 的 WebP 图片。保存设置后上传并应用。`
    applyVisualPreferences(visualPreferences.value, wallpaperPreviewUrl.value)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '壁纸处理失败，请重试。'
  } finally {
    wallpaperBusy.value = false
  }
}

function removeWallpaper() {
  if (wallpaperPreviewUrl.value.startsWith('blob:')) URL.revokeObjectURL(wallpaperPreviewUrl.value)
  wallpaperPreviewUrl.value = ''
  wallpaperBlob.value = null
  wallpaperIntent.value = 'removed'
  wallpaperMessage.value = '已选择移除壁纸，保存设置后生效。'
  applyVisualPreferences(visualPreferences.value, null)
}

function selectVisualPreset(preset: VisualPreferences['preset']) {
  visualPreferences.value = { ...visualPreferences.value, preset }
  applyVisualPreferences(visualPreferences.value, wallpaperPreviewUrl.value || null)
}

function updateVisualMotion(motion: VisualPreferences['motion']) {
  visualPreferences.value = { ...visualPreferences.value, motion }
  applyVisualPreferences(visualPreferences.value, wallpaperPreviewUrl.value || null)
}

async function loadSettings() {
  // The settings page becomes the source of truth while it is open. Cancel any
  // older app-shell appearance request so it cannot overwrite live previews.
  window.dispatchEvent(new Event('alaxee:appearance-load-superseded'))
  const accountId = user.value?.id
  if (!accountId) return
  settingsLoaded.value = false

  const [profile, settings, page, links] = await Promise.all([
    supabase.from('profiles').select('display_name,avatar_url,bio').eq('user_id', accountId).single(),
    supabase.from('user_settings').select('theme,accent,search_provider,weather_city,layout').eq('user_id', accountId).single(),
    supabase.from('public_pages').select('slug,is_enabled,avatar_url,public_email,github_url').eq('user_id', accountId).single(),
    supabase.from('bookmarks').select('id,title,is_public').eq('user_id', accountId).order('sort_order'),
  ])
  if (user.value?.id !== accountId) return

  let avatarRequest: Promise<{ url: string; error: string }> = Promise.resolve({ url: '', error: '' })
  let wallpaperRequest: Promise<{ url: string; error: string }> = Promise.resolve({ url: '', error: '' })

  if (profile.data) {
    displayName.value = profile.data.display_name
    avatarStoredValue.value = profile.data.avatar_url || null
    bio.value = profile.data.bio
    avatarChangeIntent.value = 'unchanged'

    if (isAvatarStorageReference(profile.data.avatar_url)) {
      avatarUrl.value = ''
      const storagePath = getAvatarStoragePath(profile.data.avatar_url)
      avatarRequest = (async () => {
        try {
          if (!storagePath) return { url: '', error: '头像存储路径无效。' }
          const url = await getCachedStorageSignedUrl('avatars', accountId, storagePath, 86_400)
          if (url && !await preloadWallpaperImage(url)) return { url: '', error: '头像图片暂时无法显示。' }
          return { url, error: '' }
        } catch (requestError) {
          return { url: '', error: requestError instanceof Error ? requestError.message : '头像请求失败。' }
        }
      })()
    } else {
      avatarUrl.value = profile.data.avatar_url || ''
    }
  }

  if (settings.data) {
    theme.value = fromStoredTheme(settings.data.theme, readAxTheme(settings.data.layout))
    accent.value = settings.data.accent
    searchProvider.value = settings.data.search_provider
    weatherCity.value = settings.data.weather_city
    visualPreferences.value = readVisualPreferences(settings.data.layout)
    applyTheme(theme.value)
    applyAccent(accent.value)

    if (isWallpaperStorageReference(visualPreferences.value.wallpaperRef)) {
      // Keep the currently visible wallpaper while the new private signed URL loads.
      applyVisualPreferences(visualPreferences.value, undefined, true)
      const storagePath = getWallpaperStoragePath(visualPreferences.value.wallpaperRef)
      wallpaperRequest = (async () => {
        try {
          if (!storagePath) return { url: '', error: '壁纸存储路径无效。' }
          const url = await getCachedStorageSignedUrl('wallpapers', accountId, storagePath, 86_400)
          if (url && !await preloadWallpaperImage(url)) return { url: '', error: '壁纸图片暂时无法显示。' }
          return { url, error: '' }
        } catch (requestError) {
          return { url: '', error: requestError instanceof Error ? requestError.message : '壁纸请求失败。' }
        }
      })()
    } else {
      wallpaperPreviewUrl.value = ''
      applyVisualPreferences(visualPreferences.value, null)
    }
  }

  if (page.data) {
    slug.value = page.data.slug
    publicEnabled.value = page.data.is_enabled
    publicEmail.value = page.data.public_email || ''
    githubUrl.value = page.data.github_url || ''
  }
  bookmarks.value = links.data || []

  const [avatarResult, wallpaperResult] = await Promise.all([avatarRequest, wallpaperRequest])
  if (user.value?.id !== accountId) return

  if (profile.data && isAvatarStorageReference(profile.data.avatar_url)) {
    avatarUrl.value = avatarResult.url
    if (avatarResult.error) error.value = `头像预览加载失败：${avatarResult.error}`
  }
  if (settings.data) {
    // Swap the CSS background only after the replacement image is fully decoded.
    // On a temporary signing/network failure, keep the already visible backdrop.
    if (wallpaperResult.url) {
      wallpaperPreviewUrl.value = wallpaperResult.url
      applyVisualPreferences(visualPreferences.value, wallpaperResult.url)
    }
    if (wallpaperResult.error) error.value = `壁纸预览加载失败：${wallpaperResult.error}`
  }

  const err = profile.error || settings.error || page.error || links.error
  if (err) error.value = err.message
  settingsLoaded.value = true
}

async function saveSettings() {
  if (!user.value || busy.value) return
  const accountId = user.value.id
  const cleanAvatar = avatarUrl.value.trim() || null
  const cleanEmail = publicEmail.value.trim().toLowerCase() || null
  const cleanGithub = githubUrl.value.trim() || null
  if (cleanAvatar && !isAllowedAvatarValue(cleanAvatar)) { error.value = '头像只能使用有效的 HTTPS 图片地址或本页上传的图片。'; return }
  if (cleanAvatar?.startsWith('data:') && cleanAvatar.length > MAX_AVATAR_DATA_URL_LENGTH) { error.value = '头像图片过大，请重新选择图片。'; return }
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) { error.value = '公开邮箱格式不正确。'; return }
  if (cleanGithub && !/^https:\/\/(www\.)?github\.com\/[A-Za-z0-9-]+\/?$/i.test(cleanGithub)) { error.value = 'GitHub 地址请使用 https://github.com/用户名 格式。'; return }

  busy.value = true; message.value = ''; error.value = ''
  let uploadedAvatarPath: string | null = null
  let uploadedWallpaperPath: string | null = null
  let databaseWriteAttempted = false
  try {
    const previousAvatar = avatarStoredValue.value
    let avatarToSave = avatarChangeIntent.value === 'removed' ? null : previousAvatar || cleanAvatar
    let uploadedAvatarPreviewUrl = ''

    // 只有明确选了新文件时才上传；未修改时保留存储引用，避免把会过期的签名 URL 写入数据库。
    if (avatarChangeIntent.value === 'selected' && cleanAvatar?.startsWith('data:image/')) {
      const imageBlob = avatarDataUrlToBlob(cleanAvatar)
      const extension = imageBlob.type === 'image/png' ? 'png' : imageBlob.type === 'image/jpeg' ? 'jpg' : 'webp'
      uploadedAvatarPath = `${accountId}/${crypto.randomUUID()}.${extension}`
      const { error: uploadError } = await supabase.storage.from('avatars').upload(uploadedAvatarPath, imageBlob, {
        cacheControl: '31536000', contentType: imageBlob.type, upsert: false,
      })
      if (uploadError) throw new Error(`头像上传失败：${uploadError.message}。请确认已完成头像存储配置。`)
      avatarToSave = createAvatarStorageReference(uploadedAvatarPath)
      uploadedAvatarPreviewUrl = await getCachedStorageSignedUrl('avatars', accountId, uploadedAvatarPath, 86_400)
      if (!await preloadWallpaperImage(uploadedAvatarPreviewUrl)) throw new Error('头像上传后无法加载预览图片。')
    } else if (avatarChangeIntent.value === 'selected' && cleanAvatar && !cleanAvatar.startsWith('data:')) {
      avatarToSave = cleanAvatar
    }

    let wallpaperToSave = visualPreferences.value.wallpaperRef
    let wallpaperPreviewAfterSave = wallpaperPreviewUrl.value
    if (wallpaperIntent.value === 'removed') wallpaperToSave = null
    if (wallpaperIntent.value === 'selected' && wallpaperBlob.value) {
      uploadedWallpaperPath = `${accountId}/${crypto.randomUUID()}.webp`
      const { error: wallpaperUploadError } = await supabase.storage.from('wallpapers').upload(uploadedWallpaperPath, wallpaperBlob.value, {
        cacheControl: '31536000', contentType: 'image/webp', upsert: false,
      })
      if (wallpaperUploadError) throw new Error(`壁纸上传失败：${wallpaperUploadError.message}。请确认已完成壁纸存储配置。`)
      wallpaperToSave = createWallpaperStorageReference(uploadedWallpaperPath)
      wallpaperPreviewAfterSave = await getCachedStorageSignedUrl('wallpapers', accountId, uploadedWallpaperPath, 86_400)
      if (!await preloadWallpaperImage(wallpaperPreviewAfterSave)) throw new Error('壁纸上传后无法加载预览图片。')
    }
    const visualToSave = { ...visualPreferences.value, wallpaperRef: wallpaperToSave }

    if (user.value?.id !== accountId) throw new Error('登录账号发生变化，已停止保存。')
    databaseWriteAttempted = true
    const [profileResult, savedSettings, pageResult] = await Promise.all([
      supabase.from('profiles').update({ display_name: displayName.value.trim(), avatar_url: avatarToSave, bio: bio.value.trim() }).eq('user_id', accountId).select('user_id').maybeSingle(),
      updateUserSettings(
        accountId,
        (currentLayout) => {
          if (user.value?.id !== accountId) throw new Error('登录账号发生变化，已停止保存。')
          return writeAxTheme(writeVisualPreferences(currentLayout, visualToSave), theme.value) as Json
        },
        { theme: toDatabaseTheme(theme.value), accent: accent.value, search_provider: searchProvider.value, weather_city: weatherCity.value.trim() },
      ),
      supabase.from('public_pages').update({ is_enabled: publicEnabled.value, display_name: displayName.value.trim(), bio: bio.value.trim(), avatar_url: avatarToSave, public_email: cleanEmail, github_url: cleanGithub }).eq('user_id', accountId).select('user_id').maybeSingle(),
    ])
    if (profileResult.error) throw profileResult.error
    if (pageResult.error) throw pageResult.error
    if (!profileResult.data?.user_id || !savedSettings || !pageResult.data?.user_id) {
      throw new Error('部分设置没有写入数据库。请刷新页面确认账户资料记录是否完整。')
    }
    if (user.value?.id !== accountId) throw new Error('登录账号发生变化，已停止后续操作。')

    if (uploadedAvatarPath) avatarUrl.value = uploadedAvatarPreviewUrl
    else if (!avatarToSave) avatarUrl.value = ''
    avatarStoredValue.value = avatarToSave
    avatarChangeIntent.value = 'unchanged'
    visualPreferences.value = visualToSave
    if (wallpaperPreviewUrl.value.startsWith('blob:')) URL.revokeObjectURL(wallpaperPreviewUrl.value)
    wallpaperPreviewUrl.value = wallpaperPreviewAfterSave
    wallpaperBlob.value = null
    wallpaperIntent.value = 'unchanged'

    applyTheme(theme.value)
    applyAccent(accent.value)
    localStorage.setItem(`alaxee-theme:${accountId}`, theme.value)
    message.value = '设置已保存。头像已安全保存。'
    applyVisualPreferences(visualPreferences.value, wallpaperPreviewUrl.value || null)
    window.dispatchEvent(new Event('alaxee:profile-updated'))
    window.dispatchEvent(new Event('alaxee:visual-preferences-updated'))

    // 保留旧头像文件：已导出的备份可能仍引用旧文件，立即删除会让旧备份无法完整恢复。
    uploadedAvatarPath = null
  } catch (err) {
    if (uploadedWallpaperPath) {
      if (!databaseWriteAttempted) {
        await supabase.storage.from('wallpapers').remove([uploadedWallpaperPath])
      } else {
        // 并行数据库更新可能部分成功；只有在设置记录未引用新壁纸时才清理临时文件。
        const settingsCheck = await supabase.from('user_settings').select('layout').eq('user_id', accountId).maybeSingle()
        const nextReference = createWallpaperStorageReference(uploadedWallpaperPath)
        if (!settingsCheck.error && settingsCheck.data && readVisualPreferences(settingsCheck.data.layout).wallpaperRef !== nextReference && user.value?.id === accountId) {
          await supabase.storage.from('wallpapers').remove([uploadedWallpaperPath])
        }
      }
    }
    if (uploadedAvatarPath) {
      if (!databaseWriteAttempted) {
        await supabase.storage.from('avatars').remove([uploadedAvatarPath])
      } else {
        // 并行更新可能部分成功；仅当数据库完全没有引用新文件时才清理它。
        const reference = createAvatarStorageReference(uploadedAvatarPath)
        const [profileCheck, pageCheck] = await Promise.all([
          supabase.from('profiles').select('avatar_url').eq('user_id', accountId).maybeSingle(),
          supabase.from('public_pages').select('avatar_url').eq('user_id', accountId).maybeSingle(),
        ])
        const isReferenced = profileCheck.data?.avatar_url === reference || pageCheck.data?.avatar_url === reference
        if (!isReferenced && user.value?.id === accountId) await supabase.storage.from('avatars').remove([uploadedAvatarPath])
      }
    }
    error.value = err instanceof Error ? err.message : '保存失败。部分设置可能已经写入，请重新加载检查。'
  } finally { busy.value = false }
}


function openBackupPicker() {
  backupFileInput.value?.click()
}

function downloadJsonFile(payload: Record<string, unknown>, fileName: string) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function exportBackup() {
  if (!user.value || backupBusy.value) return
  backupBusy.value = true
  backupMessage.value = ''
  backupError.value = ''
  backupDraft.value = null
  try {
    const accountId = user.value.id
    const [profile, settings, page, links, todos, notes] = await Promise.all([
      supabase.from('profiles').select('*').eq('user_id', accountId).maybeSingle(),
      supabase.from('user_settings').select('*').eq('user_id', accountId).maybeSingle(),
      supabase.from('public_pages').select('*').eq('user_id', accountId).maybeSingle(),
      supabase.from('bookmarks').select('*').eq('user_id', accountId).order('sort_order'),
      supabase.from('todos').select('*').eq('user_id', accountId).order('created_at'),
      supabase.from('notes').select('*').eq('user_id', accountId).order('updated_at'),
    ])
    const failed = [profile, settings, page, links, todos, notes].find((result) => result.error)
    if (failed?.error) throw failed.error
    if (user.value?.id !== accountId) throw new Error('账号状态发生变化，请重新操作。')

    const backup = createBackupDocument({
      accountId,
      exportedAt: new Date().toISOString(),
      profile: profile.data,
      settings: settings.data,
      publicPage: page.data,
      bookmarks: links.data || [],
      todos: todos.data || [],
      notes: notes.data || [],
    })
    const backupSize = new Blob([JSON.stringify(backup)]).size
    if (backupSize > MAX_BACKUP_FILE_SIZE) throw new Error('备份文件超过 5 MB。请先整理较早的笔记或记录后再导出。')
    const day = new Date().toISOString().slice(0, 10)
    downloadJsonFile(backup, `Alaxee-Start-备份-${day}.json`)
    backupMessage.value = `备份文件已生成：${(links.data || []).length} 个快捷入口、${(todos.data || []).length} 条待办、${(notes.data || []).length} 篇笔记。请妥善保管文件。`
  } catch (err) {
    backupError.value = err instanceof Error ? err.message : '生成备份失败，请稍后重试。'
  } finally {
    backupBusy.value = false
  }
}

async function handleBackupFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  backupMessage.value = ''
  backupError.value = ''
  backupDraft.value = null
  if (!file) return
  if (file.size > MAX_BACKUP_FILE_SIZE) {
    backupError.value = '备份文件不能超过 5 MB。'
    return
  }
  if (!user.value) {
    backupError.value = '请先登录后再恢复备份。'
    return
  }
  try {
    const parsed: unknown = JSON.parse(await file.text())
    const validation = validateBackupDocument(parsed, user.value.id)
    if (!validation.valid) throw new Error(validation.error)
    backupDraft.value = validation
    backupFileName.value = file.name
    backupMessage.value = '文件检查通过。请确认下方恢复范围后再开始恢复。'
  } catch (err) {
    backupError.value = err instanceof Error ? err.message : '无法读取备份文件。'
  }
}

async function restoreBackup() {
  const draft = backupDraft.value
  if (!user.value || !draft || backupBusy.value) return
  const accountId = user.value.id
  if (draft.accountId !== accountId) {
    backupDraft.value = null
    backupError.value = '当前登录账号与选择备份时的账号不同。为保护数据，已取消恢复，请重新选择属于当前账号的备份。'
    return
  }
  const plan = buildRestorePlan(draft.data, accountId)
  backupBusy.value = true
  backupMessage.value = ''
  backupError.value = ''
  let completed = 0
  try {
    const ensureAccount = () => {
      if (user.value?.id !== accountId) throw new Error('登录账号发生变化，已停止恢复。')
    }
    const updateSingle = async (table: 'profiles' | 'user_settings' | 'public_pages', row: Record<string, unknown> | null) => {
      if (!row) return
      ensureAccount()
      let written = 0
      let failure: string | null = null
      if (table === 'profiles') {
        const result = await supabase.from('profiles').update(row as unknown as Database['public']['Tables']['profiles']['Update']).eq('user_id', accountId).select('user_id')
        written = result.data?.length || 0
        failure = result.error?.message || null
      } else if (table === 'user_settings') {
        const settingsRow = row as unknown as Database['public']['Tables']['user_settings']['Update']
        if (settingsRow.layout === undefined) throw new Error('备份中的个人设置缺少布局数据。')
        await updateUserSettings(
          accountId,
          () => settingsRow.layout as Json,
          {
            theme: settingsRow.theme,
            accent: settingsRow.accent,
            search_provider: settingsRow.search_provider,
            weather_city: settingsRow.weather_city,
          },
          { maxAttempts: 1 },
        )
        written = 1
        failure = null
      } else {
        const result = await supabase.from('public_pages').update(row as unknown as Database['public']['Tables']['public_pages']['Update']).eq('user_id', accountId).select('user_id')
        written = result.data?.length || 0
        failure = result.error?.message || null
      }
      const tableLabel = ({ profiles: '个人资料', user_settings: '个人设置', public_pages: '公开主页配置' } as const)[table]
      if (failure) throw new Error(`${tableLabel} 恢复失败：${failure}`)
      if (written !== 1) throw new Error(`${tableLabel} 没有对应记录或没有确认写入，请检查账号状态。`)
    }
    const upsertRows = async (table: 'bookmarks' | 'todos' | 'notes', rows: Array<Record<string, unknown>>) => {
      if (!rows.length) return
      const tableLabel = ({ bookmarks: '快捷入口', todos: '待办', notes: '笔记' } as const)[table]
      for (let start = 0; start < rows.length; start += 200) {
        ensureAccount()
        const chunk = rows.slice(start, start + 200)
        let written = 0
        let failure: string | null = null
        if (table === 'bookmarks') {
          const result = await supabase.from('bookmarks').upsert(chunk as unknown as Database['public']['Tables']['bookmarks']['Insert'][], { onConflict: 'id' }).select('id')
          written = result.data?.length || 0
          failure = result.error?.message || null
        } else if (table === 'todos') {
          const result = await supabase.from('todos').upsert(chunk as unknown as Database['public']['Tables']['todos']['Insert'][], { onConflict: 'id' }).select('id')
          written = result.data?.length || 0
          failure = result.error?.message || null
        } else {
          const result = await supabase.from('notes').upsert(chunk as unknown as Database['public']['Tables']['notes']['Insert'][], { onConflict: 'id' }).select('id')
          written = result.data?.length || 0
          failure = result.error?.message || null
        }
        if (failure) throw new Error(`${tableLabel} 恢复失败：${failure}`)
        if (written !== chunk.length) throw new Error(`${tableLabel} 写入数量未能确认，请检查权限后重试。`)
      }
    }

    await updateSingle('profiles', plan.profile); completed++
    await updateSingle('user_settings', plan.settings); completed++
    await updateSingle('public_pages', plan.publicPage); completed++
    await upsertRows('bookmarks', plan.bookmarks); completed++
    await upsertRows('todos', plan.todos); completed++
    await upsertRows('notes', plan.notes); completed++

    let avatarRestoreWarning = ''
    if (plan.profile) {
      displayName.value = String(plan.profile.display_name || '')
      const restoredAvatar = String(plan.profile.avatar_url || '')
      avatarStoredValue.value = restoredAvatar || null
      avatarChangeIntent.value = 'unchanged'
      if (isAvatarStorageReference(restoredAvatar)) {
        const storagePath = getAvatarStoragePath(restoredAvatar)
        if (storagePath) {
          try {
            avatarUrl.value = await getCachedStorageSignedUrl('avatars', accountId, storagePath, 86_400)
            if (!await preloadWallpaperImage(avatarUrl.value)) avatarRestoreWarning = '头像图片暂时无法显示。'
          } catch (restoreError) {
            avatarUrl.value = ''
            avatarRestoreWarning = `头像暂时无法读取：${restoreError instanceof Error ? restoreError.message : '未知错误'}`
          }
        } else {
          avatarUrl.value = ''
          avatarRestoreWarning = '备份中的头像文件引用无效。'
        }
      } else {
        avatarUrl.value = restoredAvatar
      }
      bio.value = String(plan.profile.bio || '')
    }
    if (plan.settings) {
      theme.value = fromStoredTheme(plan.settings.theme, readAxTheme(plan.settings.layout))
      accent.value = String(plan.settings.accent || '#7c9cff')
      searchProvider.value = plan.settings.search_provider as SearchProvider
      weatherCity.value = String(plan.settings.weather_city || '')
      visualPreferences.value = readVisualPreferences(plan.settings.layout)
      applyTheme(theme.value)
      applyAccent(accent.value)
      localStorage.setItem(`alaxee-theme:${accountId}`, theme.value)
    }
    if (plan.publicPage) {
      slug.value = String(plan.publicPage.slug || '')
      publicEnabled.value = Boolean(plan.publicPage.is_enabled)
      publicEmail.value = String(plan.publicPage.public_email || '')
      githubUrl.value = String(plan.publicPage.github_url || '')
    }
    bookmarks.value = plan.bookmarks.map((bookmark) => ({ id: String(bookmark.id), title: String(bookmark.title), is_public: Boolean(bookmark.is_public) }))
    backupDraft.value = null
    backupMessage.value = `备份恢复完成。原有但不在备份中的记录没有被删除；与备份 ID 相同的记录已按备份内容更新。${avatarRestoreWarning ? ` ${avatarRestoreWarning}` : ''}`
    window.dispatchEvent(new Event('alaxee:profile-updated'))
    window.dispatchEvent(new Event('alaxee:visual-preferences-updated'))
  } catch (err) {
    const detail = err instanceof Error ? err.message : '未知错误。'
    backupError.value = `恢复在第 ${completed + 1}/6 个数据组停止：${detail}。已完成的部分不会自动回滚；可以修正问题后用同一份备份再次恢复。重复恢复是安全的，不会创建重复记录。`
  } finally {
    backupBusy.value = false
  }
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
  <section class="settings-view settings-view-spatial" :data-settings-ready="settingsLoaded">
    <div class="page-heading"><div><span class="eyebrow">偏好设置</span><h1>设置</h1><p>管理你的个人体验，以及你主动选择公开的信息。</p></div><ShieldCheck :size="28" class="muted-icon" /></div>
    <p v-if="message" class="form-success">{{ message }}</p><p v-if="error" class="form-error">{{ error }}</p>
    <div class="settings-shell">
      <nav class="settings-nav" aria-label="设置分类">
        <span class="settings-nav-heading">设置分类</span>
        <button
          v-for="(section, index) in settingsNavigation"
          :key="section.id"
          class="settings-nav-item"
          :class="{ active: activeSettingsSection === section.id }"
          type="button"
          :aria-pressed="activeSettingsSection === section.id"
          @click="activeSettingsSection = section.id"
        >
          <span class="settings-nav-index">{{ String(index + 1).padStart(2, '0') }}</span>
          <span class="settings-nav-copy"><strong>{{ section.title }}</strong><small>{{ section.description }}</small></span>
          <span class="settings-nav-arrow" aria-hidden="true">↗</span>
        </button>
      </nav>
      <div class="settings-main">
        <div class="settings-grid">
      <section v-show="activeSettingsSection === 'security'" class="settings-security-section">
        <AccountSecurityPanel />
      </section>
      <section id="profile-settings" v-show="activeSettingsSection === 'profile'" class="content-card glass-panel profile-settings-card"><span class="eyebrow">个人资料</span><h2>个人资料</h2>
        <div class="avatar-editor">
          <div class="avatar-editor-preview">
            <img v-if="avatarUrl" :src="avatarUrl" alt="头像预览" />
            <span v-else>{{ (displayName || user?.email || 'A').trim().slice(0, 1).toUpperCase() }}</span>
          </div>
          <div class="avatar-editor-actions">
            <strong>个人头像</strong>
            <small>选择本地图片即可，不需要填写图片链接。图片会自动裁切、压缩，并上传到你的私有头像存储空间。</small>
            <div class="avatar-editor-buttons">
              <button class="secondary-button" type="button" :disabled="avatarUploadBusy" @click="openAvatarPicker"><Upload :size="15" /> {{ avatarUploadBusy ? '正在处理…' : '选择图片' }}</button>
              <button v-if="avatarUrl" class="text-button avatar-remove" type="button" :disabled="avatarUploadBusy" @click="removeAvatar"><X :size="14" /> 移除头像</button>
            </div>
            <p v-if="avatarUploadMessage" class="avatar-upload-hint">{{ avatarUploadMessage }}</p>
            <input ref="avatarFileInput" class="visually-hidden" type="file" accept="image/png,image/jpeg,image/webp,image/gif" @change="handleAvatarFile" />
          </div>
        </div>
        <label class="field-label">显示名称<input v-model="displayName" class="text-input" maxlength="60" placeholder="输入你希望显示的名称" /></label>
        <label class="field-label">个人简介<textarea v-model="bio" class="text-input" rows="3" maxlength="240" placeholder="写一句简单的自我介绍…"></textarea></label>
      </section>
      <section id="appearance-settings" v-show="activeSettingsSection === 'appearance'" class="content-card glass-panel"><span class="eyebrow">外观与体验</span><h2>外观与体验</h2>
        <div class="field-label">主题
          <div class="theme-preset-grid" role="radiogroup" aria-label="视觉主题">
            <button
              v-for="option in themePresets"
              :key="option.id"
              type="button"
              role="radio"
              class="theme-preset-card"
              :class="{ selected: theme === option.id }"
              :aria-checked="theme === option.id"
              @click="selectTheme(option.id)"
            >
              <span class="theme-preset-swatch" :class="`theme-swatch-${option.id}`" aria-hidden="true"></span>
              <span class="theme-preset-copy">
                <strong>{{ option.name }}</strong>
                <small>{{ option.description }}</small>
              </span>
            </button>
            <button
              type="button"
              role="radio"
              class="theme-preset-card"
              :class="{ selected: theme === 'system' }"
              :aria-checked="theme === 'system'"
              @click="selectTheme('system')"
            >
              <span class="theme-preset-swatch theme-swatch-system" aria-hidden="true"></span>
              <span class="theme-preset-copy">
                <strong>跟随时段</strong>
                <small>白天曦光，19 点后转暮色</small>
              </span>
            </button>
          </div>
        </div>
        <label class="field-label">强调色<input v-model="accent" class="text-input color-input" type="color" /></label>
        <div class="visual-studio">
          <div class="visual-studio-heading"><div><strong>视觉主题</strong><small>四款主题共用半透明玻璃材质，以各自的环境光、色彩和动态节奏营造不同气氛。</small></div><span class="visual-live-dot">LIVE</span></div>
          <div class="visual-directions-heading"><span>FOUR SIGNATURE DIRECTIONS</span><small>四种独立气质 · 同一套流动玻璃语言</small></div>
          <div class="visual-preset-grid visual-primary-grid">
            <button v-for="preset in activeVisualPresets" :key="preset.id" class="visual-preset-card" :class="{ selected: visualPreferences.preset === preset.id }" type="button" @click="selectVisualPreset(preset.id)" :aria-pressed="visualPreferences.preset === preset.id">
              <span class="visual-preset-art" :class="`preset-art-${preset.id}`"><i></i><b></b><em></em></span>
              <span class="visual-preset-copy"><strong>{{ preset.name }}</strong><small>{{ preset.nameEn }}</small><small class="visual-preset-description">{{ preset.description }}</small></span>
              <span v-if="visualPreferences.preset === preset.id" class="visual-preset-check">✓</span>
            </button>
          </div>

          <label class="field-label visual-motion-field">动态效果<select class="text-input" :value="visualPreferences.motion" @change="updateVisualMotion(($event.target as HTMLSelectElement).value as VisualPreferences['motion'])"><option value="full">灵动 · 完整动态</option><option value="subtle">轻柔 · 减少动态</option><option value="off">静态 · 关闭动态</option></select></label>
          <div class="wallpaper-studio">
            <div class="visual-studio-heading"><div><strong>自定义背景图片</strong><small>上传自己的壁纸，主题光效会自动柔化，保留图片主体。</small></div></div>
            <div v-if="wallpaperPreviewUrl" class="wallpaper-preview" :style="{ backgroundImage: `linear-gradient(rgba(8,12,25,${visualPreferences.wallpaperOverlay}), rgba(8,12,25,${visualPreferences.wallpaperOverlay})), url(${wallpaperPreviewUrl})` }"><span>当前壁纸预览</span></div>
            <div class="wallpaper-actions"><button class="secondary-button" type="button" :disabled="wallpaperBusy" @click="openWallpaperPicker"><Upload :size="15" /> {{ wallpaperBusy ? '正在处理…' : '选择壁纸' }}</button><button v-if="wallpaperPreviewUrl || visualPreferences.wallpaperRef" class="text-button" type="button" @click="removeWallpaper"><X :size="14" /> 移除</button><input ref="wallpaperFileInput" class="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" @change="handleWallpaperFile" /></div>
            <p v-if="wallpaperMessage" class="avatar-upload-hint">{{ wallpaperMessage }}</p>
            <label v-if="wallpaperPreviewUrl" class="field-label wallpaper-slider">背景遮罩 <span>{{ Math.round(visualPreferences.wallpaperOverlay * 100) }}%</span><input v-model.number="visualPreferences.wallpaperOverlay" type="range" min="0.12" max="0.82" step="0.05" @input="applyVisualPreferences(visualPreferences, wallpaperPreviewUrl)" /></label>
            <label v-if="wallpaperPreviewUrl" class="field-label wallpaper-slider">背景柔化 <span>{{ visualPreferences.wallpaperBlur }} px</span><input v-model.number="visualPreferences.wallpaperBlur" type="range" min="0" max="12" step="1" @input="applyVisualPreferences(visualPreferences, wallpaperPreviewUrl)" /></label>
            <p class="small-muted">支持 JPG、PNG、WebP，最大 12 MB；图片会压缩为 WebP（最大 2 MB），存放在仅你本人可访问的私有空间。</p>
          </div>
        </div>
        </section>
      <section id="search-settings" v-show="activeSettingsSection === 'search'" class="content-card glass-panel search-settings-card">
        <span class="eyebrow">搜索与天气</span><h2>搜索与天气</h2>
        <p class="small-muted">设置首页搜索的默认服务，以及天气微件启动时使用的城市。</p>
        <label class="field-label">搜索引擎<select v-model="searchProvider" class="text-input"><option value="google">Google</option><option value="bing">Bing</option><option value="baidu">百度</option><option value="duckduckgo">DuckDuckGo</option></select></label>
        <label class="field-label">天气城市<input v-model="weatherCity" class="text-input" placeholder="例如 Shanghai" /></label>
      </section>
      <section v-show="activeSettingsSection === 'privacy'" class="content-card glass-panel public-settings"><span class="eyebrow">公开主页</span><h2>公开主页</h2>
        <label class="switch-row"><span><strong>启用公开主页</strong><small>关闭时，访客无法查看你的个人主页。</small></span><input v-model="publicEnabled" type="checkbox" /></label>
        <div class="public-url">{{ publicOrigin }}/u/{{ slug }}</div>
        <label class="field-label">公开邮箱（可选）<input v-model="publicEmail" class="text-input" type="email" placeholder="留空则不公开" /></label>
        <label class="field-label">GitHub 地址（可选）<input v-model="githubUrl" class="text-input" type="url" placeholder="https://github.com/username" /></label>
        <p class="small-muted">只有启用公开主页后，这里的头像、邮箱和 GitHub 地址才可被访客读取。登录邮箱和密码不会公开。</p>
      </section>
      <section v-show="activeSettingsSection === 'privacy'" class="content-card glass-panel"><span class="eyebrow">快捷入口权限</span><h2>快捷入口公开权限</h2>
        <p class="small-muted">只有启用公开主页且单独标记为公开的入口，才会出现在你的公开主页。</p>
        <div v-if="bookmarks.length" class="managed-list"><label v-for="bookmark in bookmarks" :key="bookmark.id" class="managed-item"><span class="managed-main"><strong>{{ bookmark.title }}</strong></span><span class="visibility-tag" :class="bookmark.is_public ? 'public' : 'private'">{{ bookmark.is_public ? '公开' : '私人' }}</span><input type="checkbox" :checked="bookmark.is_public" @change="toggleBookmarkPublic(bookmark)" /></label></div>
        <p v-else class="empty-state">添加快捷入口后，可以在这里逐个设置公开权限。</p>
      </section>
      <section v-show="activeSettingsSection === 'backup'" class="content-card glass-panel backup-card"><span class="eyebrow">数据安全</span><h2>数据备份与恢复</h2>
        <p class="small-muted">把个人资料、外观设置、主页配置、全部快捷入口、待办和笔记导出为一个 JSON 文件（最大 5 MB）。备份只在本地生成，不会上传到第三方。</p>
        <div class="backup-actions"><button class="primary-button compact" type="button" :disabled="backupBusy" @click="exportBackup"><Download :size="15" /> {{ backupBusy ? '处理中…' : '导出完整备份' }}</button><button class="secondary-button" type="button" :disabled="backupBusy" @click="openBackupPicker"><Upload :size="15" /> 选择备份文件</button><input ref="backupFileInput" class="visually-hidden" type="file" accept=".json,application/json" @change="handleBackupFile" /></div>
        <p v-if="backupMessage" class="form-success backup-feedback">{{ backupMessage }}</p><p v-if="backupError" class="form-error backup-feedback">{{ backupError }}</p>
        <div v-if="backupDraft" class="backup-restore-preview">
          <div class="backup-preview-heading"><strong>准备恢复：{{ backupFileName }}</strong><button class="quiet-icon" type="button" aria-label="取消恢复" @click="backupDraft = null"><X :size="15" /></button></div>
          <div class="backup-counts"><span>快捷入口 <strong>{{ backupDraft.summary.bookmarks }}</strong></span><span>待办 <strong>{{ backupDraft.summary.todos }}</strong></span><span>笔记 <strong>{{ backupDraft.summary.notes }}</strong></span></div>
          <p class="small-muted">仅支持恢复到生成备份时的同一个账号。恢复采用合并方式：相同 ID 的记录以备份为准，其他现有记录保留，不会批量删除数据。公开主页开关及每个入口的公开/私人状态也会按备份恢复，请先确认。请勿关闭页面，直到恢复完成。</p>
          <button class="primary-button compact" type="button" :disabled="backupBusy" @click="restoreBackup"><Upload :size="15" /> {{ backupBusy ? '恢复中…' : '确认合并恢复' }}</button>
        </div>
      </section>
        </div>
        <div v-if="activeSettingsSection !== 'security'" class="settings-actions"><button class="primary-button" :disabled="busy" @click="saveSettings"><Save :size="17" /> {{ busy ? '保存中…' : '保存设置' }}</button></div>
      </div>
    </div>
  </section>
</template>
